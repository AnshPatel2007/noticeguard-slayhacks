"""Open, inspect or close the single live-request batch. Every live request needs an open batch.

python -m scripts.live_batch status
python -m scripts.live_batch open --requests 40 --purpose "sealed evaluation: NoticeGuard"
python -m scripts.live_batch close
python -m scripts.live_batch release-failed --identity <request identity>

release-failed frees transport-failed requests for one deliberate retry each. The failed
attempts stay in the ledger and keep counting toward the cap.
"""

import argparse
import json

from app.services.audit import gemini


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    opened = sub.add_parser("open")
    opened.add_argument("--requests", type=int, required=True)
    opened.add_argument("--purpose", required=True)
    sub.add_parser("status")
    sub.add_parser("close")
    released = sub.add_parser("release-failed")
    released.add_argument("--identity", required=True)
    args = parser.parse_args()
    if args.command == "open":
        print(json.dumps({"opened": gemini.open_batch(args.requests, args.purpose)}))
    elif args.command == "close":
        print(json.dumps({"closed": gemini.close_batch()}))
    elif args.command == "release-failed":
        print(json.dumps({"released": gemini.release_failed(args.identity)}))
    print(json.dumps({"batch": gemini.batch_status(), "limit": gemini.LIMIT}, indent=1))


if __name__ == "__main__":
    main()
