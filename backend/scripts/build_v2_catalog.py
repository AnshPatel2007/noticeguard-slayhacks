"""Build the reviewer catalog from the development tier of corpus v2 (inputs only, no labels).

Run from backend: python -m scripts.build_v2_catalog (using the backend virtual environment)
"""

import json
import re
from pathlib import Path

from evaluation.corpus_v2 import FAMILIES, ROOT, digest, notice_input

OUT = Path(__file__).resolve().parents[2] / "data/synthetic/v2/catalog.json"


def main():
    families = {}
    for family in FAMILIES["development"]:
        raw = ROOT / "development/raw" / f"{family}-author.report.txt"
        data = json.loads(
            re.search(r"```json\s*(\{.*\})\s*```", raw.read_text(encoding="utf-8"), re.S).group(1)
        )
        families[family] = {
            "district": data["district"],
            "template_style": data["template_style"],
            "decision_basis": data["case_record"]["decision_basis"],
            "source": f"evals/v2/development/raw/{raw.name} (sha256 {digest(raw)})",
            "versions": [
                {
                    "id": v["id"],
                    "title": v["title"],
                    "edit_note": v["edit_note"],
                    "input": notice_input(data["case_record"], v).model_dump(mode="json"),
                }
                for v in data["versions"]
            ],
        }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps({"families": families}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(OUT, sum(len(f["versions"]) for f in families.values()), "versions")


if __name__ == "__main__":
    main()
