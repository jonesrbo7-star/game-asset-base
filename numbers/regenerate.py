"""Command entry for regenerating the balance projection."""

from __future__ import annotations

import sys

from numbers.project import write_simulation


def main(argv: list[str] | None = None) -> None:
    args = list(sys.argv[1:] if argv is None else argv)
    if args:
        raise SystemExit("usage: python3 -m numbers.regenerate")
    json_path, note_path = write_simulation()
    print(json_path)
    print(note_path)


if __name__ == "__main__":
    main()
