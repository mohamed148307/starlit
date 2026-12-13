#!/usr/bin/env python3
"""Site check run by .github/workflows/site-check.yml on every push and pull request.

Fails when something a visitor or the in-app updater relies on is broken:
  1. every *.json file at the site root parses as JSON;
  2. latest.json has the fields the updaters read, with a 64-hex sha256 and a size;
  3. every local file that index.html, the stylesheets and the JSON files point to exists;
  4. every JavaScript file under assets/ is valid syntax (node --check);
  5. every GitHub release download in latest.json exists on GitHub, with the size
     latest.json gives (read with the gh CLI). Skipped with --offline.

Run locally from the repo root:  python .github/scripts/check_site.py [--offline]
"""
import glob
import html.parser
import json
import os
import re
import subprocess
import sys

ROOT = os.getcwd()
HEX64 = re.compile(r"^[0-9a-f]{64}$")
LOCAL_REF = re.compile(r"""["'(]((?:\./)?(?:assets|media|icons)/[^"')\s?#]+)""")
errors = []


def fail(msg):
    errors.append(msg)
    print("::error::" + msg)


def local_target(ref):
    ref = ref.split("#", 1)[0].split("?", 1)[0]
    if not ref or ref.startswith(("http:", "https:", "data:", "mailto:", "javascript:", "//", "#")):
        return None
    return os.path.normpath(os.path.join(ROOT, ref.lstrip("./") if ref.startswith("./") else ref))


class RefCollector(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ("src", "href") and value:
                self.refs.append(value)


def check_json():
    data = {}
    for path in sorted(glob.glob(os.path.join(ROOT, "*.json"))):
        name = os.path.basename(path)
        try:
            with open(path, encoding="utf-8") as fp:
                data[name] = json.load(fp)
        except ValueError as exc:
            fail("{}: not valid JSON ({})".format(name, exc))
    return data


def check_latest(latest):
    if latest is None:
        fail("latest.json is missing or broken; the in-app updater reads it")
        return []
    links = []

    def need(obj, where, url_key, sha_key, size_key):
        url, sha, size = obj.get(url_key), obj.get(sha_key), obj.get(size_key)
        if not isinstance(url, str) or not url.startswith("https://"):
            fail("{}: '{}' must be an https link".format(where, url_key))
        else:
            links.append((url, size))
        if not isinstance(sha, str) or not HEX64.match(sha):
            fail("{}: '{}' must be 64 lowercase hex characters".format(where, sha_key))
        if not isinstance(size, int) or size <= 0:
            fail("{}: '{}' must be a positive whole number".format(where, size_key))

    if not isinstance(latest.get("version"), str) or not latest.get("version"):
        fail("latest.json: 'version' is missing")
    need(latest, "latest.json", "url", "sha256", "size")
    for key in ("installer_url", "site_installer_url"):
        if key in latest:
            sha_key = key.replace("url", "sha256")
            size_key = key.replace("url", "size")
            if sha_key in latest:
                need(latest, "latest.json", key, sha_key, size_key)
    for name, comp in (latest.get("components") or {}).items():
        where = "latest.json components.{}".format(name)
        if not isinstance(comp.get("version"), str):
            fail(where + ": 'version' is missing")
        need(comp, where, "url", "sha256", "size")
        if "signed_url" in comp:
            need(comp, where, "signed_url", "signed_sha256", "signed_size")
    return links


def check_files(json_texts):
    sources = {}
    index = os.path.join(ROOT, "index.html")
    if not os.path.isfile(index):
        fail("index.html is missing")
    else:
        with open(index, encoding="utf-8") as fp:
            text = fp.read()
        parser = RefCollector()
        parser.feed(text)
        for ref in parser.refs:
            sources.setdefault(ref, "index.html")
        for ref in LOCAL_REF.findall(text):
            sources.setdefault(ref, "index.html")
    for css in glob.glob(os.path.join(ROOT, "assets", "**", "*.css"), recursive=True):
        with open(css, encoding="utf-8") as fp:
            for ref in re.findall(r"url\(\s*['\"]?([^'\")]+)", fp.read()):
                target = local_target(ref)
                if target and not os.path.exists(os.path.join(os.path.dirname(css), ref.split("?")[0])):
                    fail("{}: points to {}, which does not exist".format(os.path.relpath(css, ROOT), ref))
    for name, text in json_texts.items():
        for ref in LOCAL_REF.findall(text):
            sources.setdefault(ref, name)
    for ref, where in sorted(sources.items()):
        target = local_target(ref)
        if target and not os.path.exists(target):
            fail("{}: points to {}, which does not exist".format(where, ref))
    print("checked {} local file references".format(len(sources)))


def check_js():
    files = sorted(glob.glob(os.path.join(ROOT, "assets", "**", "*.js"), recursive=True))
    for path in files:
        with open(path, encoding="utf-8") as fp:
            source = fp.read()
        is_module = re.search(r"^\s*(import|export)\s", source, re.M) is not None
        args = ["node", "--check"]
        if is_module:
            args += ["--input-type=module"]
            run = subprocess.run(args, input=source, capture_output=True, text=True)
        else:
            run = subprocess.run(args + [path], capture_output=True, text=True)
        if run.returncode != 0:
            fail("{}: JavaScript syntax error\n{}".format(os.path.relpath(path, ROOT), run.stderr.strip()))
    print("checked {} JavaScript files".format(len(files)))


RELEASE_URL = re.compile(
    r"^https://github\.com/([^/]+)/([^/]+)/releases/(?:latest/download|download/([^/]+))/([^/?#]+)$")


def release_assets(owner, repo, tag, cache):
    key = (owner, repo, tag)
    if key not in cache:
        path = "repos/{}/{}/releases/{}".format(owner, repo, "tags/" + tag if tag else "latest")
        run = subprocess.run(["gh", "api", path, "--jq", "[.assets[] | {name, size}]"],
                             capture_output=True, text=True)
        cache[key] = {a["name"]: a["size"] for a in json.loads(run.stdout)} if run.returncode == 0 else None
    return cache[key]


def check_links(links):
    cache = {}
    for url, size in sorted(set(links)):
        match = RELEASE_URL.match(url)
        if not match:
            print("not a GitHub release link, not checked: " + url)
            continue
        owner, repo, tag, name = match.groups()
        assets = release_assets(owner, repo, tag, cache)
        where = "release " + (tag or "latest")
        if assets is None:
            fail("{} not found on GitHub, so this download is broken: {}".format(where, url))
        elif name not in assets:
            fail("{} has no file {}, so this download is broken: {}".format(where, name, url))
        elif isinstance(size, int) and assets[name] != size:
            fail("{}: {} is {} bytes on GitHub but latest.json says {}; the updater will reject it".format(
                where, name, assets[name], size))
    print("checked {} download links".format(len(set(links))))


def main():
    offline = "--offline" in sys.argv
    data = check_json()
    texts = {}
    for name in data:
        with open(os.path.join(ROOT, name), encoding="utf-8") as fp:
            texts[name] = fp.read()
    links = check_latest(data.get("latest.json"))
    check_files(texts)
    check_js()
    if not offline:
        check_links(links)
    if errors:
        print("\n{} problem(s) found.".format(len(errors)))
        return 1
    print("\nSite check passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
