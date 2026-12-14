# meanings-work.json — split archive

`scripts/meanings-work.json` (5212102 bytes, sha256 `e81db189f040000f87076c0564f9daef7c41748b6a1d2b60e50f58debe72dacb`) exceeds the
single-file push limit, so it is published in 3 parts split at line
boundaries. Each part is a fragment, not standalone JSON.

Reassemble exactly (byte-identical):

```sh
cat meanings-work.part1.json meanings-work.part2.json meanings-work.part3.json > meanings-work.json
sha256sum meanings-work.json   # expect e81db189f040000f87076c0564f9daef7c41748b6a1d2b60e50f58debe72dacb
```

Parts:
- `scripts/meanings-work.part1.json` — 2399435 bytes, sha256 `338ce13fb22c5b5c67887c2761dc6c26a409c0b1546d464016d6f3f32abcc536`
- `scripts/meanings-work.part2.json` — 2399919 bytes, sha256 `a15e2c7dbb191f15adf06cf9c85a7ca095d07528d9e798c7674381d498d6a4f5`
- `scripts/meanings-work.part3.json` — 412748 bytes, sha256 `3c913a263e7c2b812cfe9c9c058e0a4a042369ad12caf180daeab7b1c95d2620`
