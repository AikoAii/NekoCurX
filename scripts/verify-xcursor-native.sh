#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <path-to-theme-Linux.zip>" >&2
  exit 1
fi

ZIP_PATH="$1"
if [[ ! -f "${ZIP_PATH}" ]]; then
  echo "Archive not found: ${ZIP_PATH}" >&2
  exit 1
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "${TMP_DIR}"' EXIT

echo "==> Archive listing (checking permissions & symlinks)"
unzip -l "${ZIP_PATH}"

unzip -q "${ZIP_PATH}" -d "${TMP_DIR}"
THEME_DIR="$(find "${TMP_DIR}" -mindepth 1 -maxdepth 1 -type d | head -n 1)"

if [[ -z "${THEME_DIR}" ]]; then
  echo "No root theme directory found inside archive." >&2
  exit 1
fi

echo ""
echo "==> Validating install.sh & uninstall.sh syntax"
bash -n "${THEME_DIR}/install.sh"
if [[ -f "${THEME_DIR}/uninstall.sh" ]]; then
  bash -n "${THEME_DIR}/uninstall.sh"
fi
echo "bash -n OK"

echo ""
echo "==> Checking XCursor magic with 'file'"
if command -v file >/dev/null 2>&1; then
  for cursor in "${THEME_DIR}/cursors"/*; do
    if [[ -f "${cursor}" && ! -L "${cursor}" ]]; then
      file "${cursor}"
    fi
  done
else
  echo "'file' utility not installed; skipping."
fi

echo ""
echo "==> Optional xcur2png inspection"
if command -v xcur2png >/dev/null 2>&1; then
  CHECK_OUT="${TMP_DIR}/xcur2png_out"
  mkdir -p "${CHECK_OUT}"
  FIRST_CURSOR="$(find "${THEME_DIR}/cursors" -type f | head -n 1)"
  if [[ -n "${FIRST_CURSOR}" ]]; then
    echo "Extracting ${FIRST_CURSOR}..."
    (cd "${CHECK_OUT}" && xcur2png "${FIRST_CURSOR}")
    ls -la "${CHECK_OUT}"
  fi
else
  echo "'xcur2png' not installed; skipping."
fi

echo ""
echo "Native Linux validation completed."
