# Randa Car Build Book

Step-by-step book for building and installing the hand-built box (perfboard unit `proto_a`).
Open `site/index.html` in a browser (works offline).

Rebuild after editing `gen/pages.py` or `gen/diagrams.py`:

```bash
cd docs/build-book/gen
python3 diagrams.py && python3 pages.py
```

The test programs the book uses are in [`firmware/bench`](../../firmware/bench); pins come from `firmware/include/board.h`.
The zip handed out also contains a copy of them in `code/bench`.
