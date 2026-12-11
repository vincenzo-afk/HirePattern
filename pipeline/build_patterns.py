"""Offline data pipeline: interview experiences -> structured company patterns.

Usage:
  python pipeline/build_patterns.py pipeline/experiences.sample.json -o data/company_patterns.generated.json
  python pipeline/build_patterns.py --llm experiences.json   # also extract question types with Groq
  python pipeline/build_patterns.py --fetch URL [URL ...]    # scrape article text (respect site ToS/robots.txt)

Input: JSON list of {"company": str, "text": str}. Skill weights are the share of
experiences that mention each skill's keywords. Set GROQ_API_KEY to also have an LLM
extract question types (optional; keyword counting works without it).
"""
import argparse, json, os, re, sys
from collections import Counter, defaultdict

SKILLS = {
    "Aptitude": ["aptitude", "quant", "percentage", "time and work", "profit"],
    "Logical Reasoning": ["reasoning", "puzzle", "seating", "blood relation"],
    "DSA": ["array", "linked list", "tree", "graph", "dynamic programming", "dp", "sorting"],
    "C & Pointers": ["pointer", "malloc", "printf", "c language"],
    "OOP": ["oop", "inheritance", "polymorphism", "encapsulation", "abstraction"],
    "DBMS & SQL": ["sql", "dbms", "normalization", "join", "acid"],
    "Operating Systems": ["deadlock", "semaphore", "process", "thread", "paging"],
    "Computer Networks": ["osi", "tcp", "udp", "http", "ip address"],
    "Low-Level Design": ["design a", "booking system", "lld", "class diagram"],
}


def count_skills(texts):
    counts = Counter()
    for t in texts:
        low = t.lower()
        for skill, kws in SKILLS.items():
            if any(re.search(r"\b" + re.escape(k) + r"\b", low) for k in kws):
                counts[skill] += 1
    return counts


def to_weights(counts, top=6):
    top_items = counts.most_common(top)
    total = sum(c for _, c in top_items) or 1
    return [{"name": s, "weight": round(c * 100 / total)} for s, c in top_items]


GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


def llm_extract(text, post=None):
    """Ask Groq for skills + question types in one experience. Returns None on any failure."""
    import urllib.request
    key = os.environ.get("GROQ_API_KEY")
    if not key:
        return None
    body = json.dumps({
        "model": os.environ.get("GROQ_MODEL") or "openai/gpt-oss-120b",
        "temperature": 0,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": "Extract structured data from an interview experience. Reply with JSON only."},
            {"role": "user", "content": "Skills (choose only from: " + ", ".join(SKILLS) + "). "
             'Return {"skills": [names], "question_types": [short phrases]}.\n\n' + text[:8000]},
        ],
    }).encode()
    try:
        if post is None:
            req = urllib.request.Request(GROQ_URL, body, {"Content-Type": "application/json", "Authorization": "Bearer " + key, "User-Agent": "hirepattern-pipeline"})
            with urllib.request.urlopen(req, timeout=30) as r:
                raw = json.load(r)
        else:
            raw = post(body)
        out = json.loads(raw["choices"][0]["message"]["content"])
        skills = [s for s in out.get("skills", []) if s in SKILLS]
        qtypes = [q.strip() for q in out.get("question_types", []) if isinstance(q, str) and q.strip()]
        return {"skills": skills, "question_types": qtypes}
    except Exception as e:  # network, quota, bad JSON: fall back to keywords
        print(f"llm_extract failed: {e}", file=sys.stderr)
        return None


def build(experiences, use_llm=False, post=None):
    by_company = defaultdict(list)
    for e in experiences:
        by_company[e["company"].strip()].append(e["text"])
    out = []
    for company, texts in sorted(by_company.items()):
        counts = count_skills(texts)
        qtypes = Counter()
        if use_llm:
            for t in texts:
                got = llm_extract(t, post)
                if got:
                    kw = count_skills([t])
                    for s_ in set(got["skills"]) - set(kw):
                        counts[s_] += 1  # LLM caught a skill the keywords missed
                    qtypes.update(q.lower() for q in got["question_types"])
        entry = {
            "slug": re.sub(r"[^a-z0-9]+", "-", company.lower()).strip("-"),
            "name": company,
            "experiences_analyzed": len(texts),
            "skills": to_weights(counts),
        }
        if qtypes:
            entry["question_types"] = [q for q, _ in qtypes.most_common(6)]
        out.append(entry)
    return out


def fetch(url):
    import requests
    from bs4 import BeautifulSoup
    html = requests.get(url, timeout=20, headers={"User-Agent": "HirePattern-pipeline"}).text
    soup = BeautifulSoup(html, "html.parser")
    article = soup.find("article") or soup.body
    return article.get_text(" ", strip=True) if article else ""


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("input", nargs="?")
    p.add_argument("-o", "--output")
    p.add_argument("--fetch", nargs="+")
    p.add_argument("--llm", action="store_true", help="use Groq (GROQ_API_KEY) to refine skills and extract question types")
    a = p.parse_args(argv)
    if a.fetch:
        print(json.dumps([{"url": u, "text": fetch(u)} for u in a.fetch], indent=2))
        return 0
    if not a.input:
        p.error("input file required")
    with open(a.input, encoding="utf-8") as f:
        result = build(json.load(f), use_llm=a.llm)
    text = json.dumps(result, indent=2)
    if a.output:
        with open(a.output, "w", encoding="utf-8") as f:
            f.write(text)
    else:
        print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
