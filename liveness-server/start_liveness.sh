#!/bin/bash
source ~/.zshrc 2>/dev/null || source ~/.bashrc 2>/dev/null
eval "$(conda shell.bash hook)"
conda activate ocr_env
cd "$(dirname "$0")"
python liveness_api.py

