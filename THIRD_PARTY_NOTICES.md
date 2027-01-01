# Drittlizenz-Hinweise

Diese Übersicht betrifft die in `backend/pyproject.toml` und
`frontend/package.json` direkt angegebenen Abhängigkeiten einschließlich
Entwicklungs- und Build-Werkzeugen. Sie ersetzt nicht die jeweiligen
Lizenztexte und Copyright-Hinweise der Projekte.

Die Python-Versionen unten sind überprüfte Referenzversionen, **keine
Festlegung**: Das Projekt hat kein Python-Lockfile. Die Frontend-Versionen
entsprechen `frontend/package-lock.json`. Bei anderen Versionen können sich
Lizenzangaben und Abhängigkeiten ändern.

## Python

| Paket | Referenzversion | Lizenz |
|---|---:|---|
| [alembic](https://pypi.org/project/alembic/1.20.1/) | 1.20.1 | MIT |
| [argon2-cffi](https://pypi.org/project/argon2-cffi/25.1.0/) | 25.1.0 | MIT |
| [fastapi](https://pypi.org/project/fastapi/0.170.9/) | 0.170.9 | MIT |
| [pillow](https://pypi.org/project/pillow/12.3.0/) | 12.3.0 | MIT-CMU |
| [pypdf](https://pypi.org/project/pypdf/6.21.4/) | 6.21.4 | BSD-3-Clause |
| [pypdfium2](https://pypi.org/project/pypdfium2/5.16.1/) | 5.16.1 | BSD-3-Clause, Apache-2.0 und weitere Abhängigkeitslizenzen |
| [pytesseract](https://pypi.org/project/pytesseract/0.3.13/) | 0.3.13 | Apache-2.0 |
| [python-multipart](https://pypi.org/project/python-multipart/0.0.37/) | 0.0.37 | Apache-2.0 |
| [sqlalchemy](https://pypi.org/project/sqlalchemy/2.1.10/) | 2.1.10 | MIT |
| [uvicorn](https://pypi.org/project/uvicorn/0.58.0/) | 0.58.0 | BSD-3-Clause |
| [httpx](https://pypi.org/project/httpx/0.29.0/) | 0.29.0 | BSD-3-Clause |
| [pytest](https://pypi.org/project/pytest/8.4.2/) | 8.4.2 | MIT |
| [ruff](https://pypi.org/project/ruff/0.17.8/) | 0.17.8 | MIT |
| [setuptools](https://pypi.org/project/setuptools/84.2.1/) | 84.2.1 | MIT |

`httpx`, `pytest` und `ruff` sind Entwicklungsabhängigkeiten; `setuptools`
ist das Build-Werkzeug. Bei `pypdfium2` sind insbesondere die Lizenztexte des
mitgelieferten PDFium und seiner Bestandteile zu berücksichtigen; siehe die
[PDFium-Lizenzhinweise](https://github.com/pypdfium2-team/pypdfium2/blob/main/BUILD_LICENSES/pdfium.txt)
und die Lizenzdateien im jeweils verwendeten Paket.

## Frontend

| Paket | Lockfile-Version | Lizenz |
|---|---:|---|
| [@hookform/resolvers](https://www.npmjs.com/package/@hookform/resolvers/v/7.0.13) | 7.0.13 | MIT |
| [@vitejs/plugin-react](https://www.npmjs.com/package/@vitejs/plugin-react/v/4.7.0) | 4.7.0 | MIT |
| [jspdf](https://www.npmjs.com/package/jspdf/v/4.2.1) | 4.2.1 | MIT |
| [react](https://www.npmjs.com/package/react/v/19.3.1) | 19.3.1 | MIT |
| [react-dom](https://www.npmjs.com/package/react-dom/v/19.3.1) | 19.3.1 | MIT |
| [react-hook-form](https://www.npmjs.com/package/react-hook-form/v/7.93.0) | 7.93.0 | MIT |
| [react-router-dom](https://www.npmjs.com/package/react-router-dom/v/7.18.7) | 7.18.7 | MIT |
| [zod](https://www.npmjs.com/package/zod/v/4.6.7) | 4.6.7 | MIT |
| [@eslint/js](https://www.npmjs.com/package/@eslint/js/v/10.0.1) | 10.0.1 | MIT |
| [@testing-library/jest-dom](https://www.npmjs.com/package/@testing-library/jest-dom/v/6.9.1) | 6.9.1 | MIT |
| [@testing-library/react](https://www.npmjs.com/package/@testing-library/react/v/16.3.3) | 16.3.3 | MIT |
| [@testing-library/user-event](https://www.npmjs.com/package/@testing-library/user-event/v/14.6.15) | 14.6.15 | MIT |
| [@types/react](https://www.npmjs.com/package/@types/react/v/19.3.3) | 19.3.3 | MIT |
| [@types/react-dom](https://www.npmjs.com/package/@types/react-dom/v/19.3.0) | 19.3.0 | MIT |
| [eslint](https://www.npmjs.com/package/eslint/v/10.16.0) | 10.16.0 | MIT |
| [eslint-plugin-react-hooks](https://www.npmjs.com/package/eslint-plugin-react-hooks/v/7.1.1) | 7.1.1 | MIT |
| [eslint-plugin-react-refresh](https://www.npmjs.com/package/eslint-plugin-react-refresh/v/0.5.8) | 0.5.8 | MIT |
| [globals](https://www.npmjs.com/package/globals/v/16.5.0) | 16.5.0 | MIT |
| [jsdom](https://www.npmjs.com/package/jsdom/v/29.1.1) | 29.1.1 | MIT |
| [prettier](https://www.npmjs.com/package/prettier/v/3.10.2) | 3.10.2 | MIT |
| [typescript](https://www.npmjs.com/package/typescript/v/5.9.3) | 5.9.3 | Apache-2.0 |
| [typescript-eslint](https://www.npmjs.com/package/typescript-eslint/v/8.75.0) | 8.75.0 | MIT |
| [vite](https://www.npmjs.com/package/vite/v/6.4.6) | 6.4.6 | MIT |
| [vitest](https://www.npmjs.com/package/vitest/v/5.1.2) | 5.1.2 | MIT |

Ab `@eslint/js` sind die Pakete in `devDependencies` aufgeführt. Die
Lizenzangaben stammen aus dem Lockfile; die verlinkten Paketseiten und die
jeweiligen Paketarchive enthalten weitere Lizenz- und Copyright-Hinweise.

## Weitere Komponenten und Weitergabe

Der lokale Container-Build verwendet [Tesseract OCR](https://github.com/tesseract-ocr/tesseract)
und [Sprachdaten](https://github.com/tesseract-ocr/tessdata_fast), jeweils
Apache-2.0 laut Upstream. Systempakete und native Bibliotheken haben eigene
Lizenzbedingungen.

Diese Liste ist **kein vollständiges Inventar transitiver Abhängigkeiten**.
Wer ein Frontend-Bundle, ein Container-Image oder andere erzeugte Artefakte
weitergibt, muss die tatsächlich enthaltenen Komponenten und ihre Lizenzen
ermitteln und die jeweiligen Lizenztexte, Copyright- und gegebenenfalls
NOTICE-Hinweise entsprechend beilegen.
