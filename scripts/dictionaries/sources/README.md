# Dictionary sources

Raw sources of `scripts/dictionaries/build.ts`, downloaded once and kept locally. Everything in this
folder but this file is ignored by git.

| Source       | Version        | Downloaded | Address                                                                                       | Expected here                                                                      |
| ------------ | -------------- | ---------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Lexique 4.00 | 4.00           | 2026-12-06 | http://www.lexique.org/databases/Lexique400/Lexique400.zip                                    | `Lexique400/Lexique4.tsv`                                                          |
| SCOWL        | 2020.12.07     | 2026-12-06 | https://downloads.sourceforge.net/wordlist/scowl-2020.12.07.tar.gz                            | `scowl/` (archive content)                                                         |
| AGID         | 2016.01.19     | 2026-12-06 | https://downloads.sourceforge.net/wordlist/agid-2016.01.19.tar.gz                             | `agid/` (archive content)                                                          |
| wordfreq     | 3.1.1          | 2026-12-06 | https://pypi.org/project/wordfreq/                                                            | `en-freq.tsv` (export below)                                                       |
| LDNOOBW      | commit 5faf2ba | 2026-12-06 | https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words (`fr`, `en`) | `ldnoobw/` (copied once, normalized, into `../blacklist/`; not read by the script) |

```sh
cd scripts/dictionaries/sources
curl -LO http://www.lexique.org/databases/Lexique400/Lexique400.zip
unzip -j Lexique400.zip 'Lexique4/Lexique4.tsv' -d Lexique400
mkdir scowl agid
curl -L https://downloads.sourceforge.net/wordlist/scowl-2020.12.07.tar.gz | tar -xz -C scowl --strip-components=1
curl -L https://downloads.sourceforge.net/wordlist/agid-2016.01.19.tar.gz | tar -xz -C agid --strip-components=1
```

wordfreq is a Python library: export the English frequencies once, from a virtual environment
outside the repository.

```sh
python3 -m venv /tmp/wordfreq && /tmp/wordfreq/bin/pip install 'wordfreq==3.1.1'
/tmp/wordfreq/bin/python -c "
import re
from wordfreq import top_n_list, zipf_frequency
with open('en-freq.tsv', 'w') as f:
    f.write('word\tzipf\n')
    for w in top_n_list('en', 400000, wordlist='large'):
        if re.fullmatch('[a-z]+', w):
            f.write(f'{w}\t{zipf_frequency(w, \"en\", wordlist=\"large\")}\n')
"
```
