#!/usr/bin/env python3
"""
.agents/scripts/get-agent-def.py — Extract ProjektBox agent metadata and system prompt for define_subagent.
Adapted from Antigravity-Game-Studios (MIT).
Usage:
    python3 .agents/scripts/get-agent-def.py <agent-name>
    python3 .agents/scripts/get-agent-def.py --list
"""
import json
import os
import re
import sys


SUPERVISORY_ROLES = {
    "studio-director",
    "technical-director",
    "project-manager",
    "game-director",
    "architect",
    "game-developer",
    "frontend-specialist",
    "backend-specialist",
    "qa-lead",
    "qa-security-reviewer",
}


def get_agents_dir() -> str:
    return os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "agents")


def parse_agent_file(path: str, fallback_name: str) -> dict:
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()

    parts = re.split(r"^---\s*$", content, maxsplit=2, flags=re.MULTILINE)
    if len(parts) >= 3:
        frontmatter = parts[1]
        prompt = parts[2].strip()
    else:
        frontmatter = ""
        prompt = content.strip()

    name_match = re.search(r'^name:\s*(.+)$', frontmatter, re.MULTILINE)
    desc_match = re.search(r'^description:\s*(.+)$', frontmatter, re.MULTILINE)

    def _unquote(val: str) -> str:
        s = val.strip()
        if len(s) >= 2 and ((s[0] == '"' and s[-1] == '"') or (s[0] == "'" and s[-1] == "'")):
            return s[1:-1]
        return s

    agent_name = _unquote(name_match.group(1)) if name_match else fallback_name
    desc = _unquote(desc_match.group(1)) if desc_match else f"ProjektBox Studio specialist: {agent_name}"

    return {
        "name": agent_name,
        "slug": fallback_name,
        "description": desc,
        "system_prompt": prompt,
        "enable_write_tools": True,
        "enable_subagent_tools": fallback_name in SUPERVISORY_ROLES,
        "enable_mcp_tools": True,
    }


def list_agents() -> list[dict]:
    agents_dir = get_agents_dir()
    results = []
    for filename in sorted(os.listdir(agents_dir)):
        if not filename.endswith(".md"):
            continue
        slug = filename[:-3]
        data = parse_agent_file(os.path.join(agents_dir, filename), slug)
        results.append({"slug": slug, "name": data["name"], "description": data["description"]})
    return results


def main() -> None:
    if len(sys.argv) < 2 or sys.argv[1] in ("-h", "--help"):
        print("Usage: python3 .agents/scripts/get-agent-def.py <agent-name|--list|--validate-all>")
        sys.exit(0)

    arg = sys.argv[1]
    if arg == "--list":
        print(json.dumps(list_agents(), indent=2, ensure_ascii=False))
        return

    if arg == "--validate-all":
        agents_dir = get_agents_dir()
        count = 0
        for filename in sorted(os.listdir(agents_dir)):
            if not filename.endswith(".md"):
                continue
            slug = filename[:-3]
            data = parse_agent_file(os.path.join(agents_dir, filename), slug)
            if not data["name"] or not data["description"] or not data["system_prompt"]:
                print(f"INVALID agent file: {filename}", file=sys.stderr)
                sys.exit(1)
            count += 1
        print(f"OK: validated {count} ProjektBox agent specs.")
        return

    clean_name = os.path.basename(arg)
    if clean_name.endswith(".md"):
        clean_name = clean_name[:-3]

    path = os.path.join(get_agents_dir(), f"{clean_name}.md")
    if not os.path.exists(path):
        print(f"Error: Agent spec not found for '{clean_name}' at {path}", file=sys.stderr)
        sys.exit(1)

    print(json.dumps(parse_agent_file(path, clean_name), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
