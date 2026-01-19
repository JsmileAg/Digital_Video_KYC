#!/bin/bash

echo "🚀 Setting up Face Recognition Backend..."

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed. Please install Python 3.8 or higher."
    exit 1
fi

echo "✓ Python 3 found"

# Create virtual environment
echo "📦 Creating virtual environment..."
python3 -m venv venv

# Activate virtual environment
echo "🔄 Activating virtual environment..."
source venv/bin/activate

# Upgrade pip
echo "⬆️  Upgrading pip..."
pip install --upgrade pip

# Install requirements
echo "📥 Installing dependencies..."
pip install -r requirements.txt

# Create necessary directories
echo "📁 Creating necessary directories..."
mkdir -p reference_images
mkdir -p captured_images

echo "✅ Setup complete!"
echo ""
echo "To start the Face Recognition server:"
echo "1. Activate virtual environment: source venv/bin/activate"
echo "2. Run server: python app.py"
echo ""
echo "The server will run on: http://localhost:5002"

