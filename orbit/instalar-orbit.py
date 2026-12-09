"""Roda o install.py do HM Orbit no Windows com a detecção de versão do Claude Code corrigida.

O install.py chama subprocess.run(["claude", "--version"]), que no Windows não acha o claude.cmd do npm
(CreateProcess não usa PATHEXT); a detecção falha e ele acha que o Claude Code é antigo. Aqui a mesma checagem
roda pelo caminho que shutil.which resolve. Nada do Orbit é alterado no disco.
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

orbit = Path.home() / ".hm-skills-orbit" / "scripts"
sys.path.insert(0, str(orbit))
import install  # noqa: E402


def claude_supports_on_failure() -> bool:
    claude = shutil.which("claude")
    if claude is None:
        return False
    out = subprocess.run([claude, "--version"], capture_output=True, text=True, timeout=10, check=False).stdout
    match = re.search(r"(\d+)\.(\d+)\.(\d+)", out)
    return match is not None and tuple(int(g) for g in match.groups()) >= install.ON_FAILURE_MIN


install.claude_supports_on_failure = claude_supports_on_failure
print("detecção corrigida:", claude_supports_on_failure())
sys.argv = ["install.py", *sys.argv[1:]]
sys.exit(install.main())
