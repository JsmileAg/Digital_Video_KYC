#!/bin/bash

echo "============================================"
echo "  Starting Integrated KYC System"
echo "============================================"

cd "$(dirname "$0")"

# Function to check ports
check_port() {
    if lsof -Pi :$1 -sTCP:LISTEN -t >/dev/null ; then
        return 1
    else
        return 0
    fi
}

# Start Backend
if check_port 5001; then
    echo "Starting Backend (port 5001)..."
    cd backend
    npm start > /tmp/kyc_backend.log 2>&1 &
    cd ..
    sleep 2
else
    echo "Backend already running on port 5001"
fi

# Start Face Recognition
if check_port 5002; then
    echo "Starting Face Recognition (port 5002)..."
    cd face-recognition-backend
    conda run -n ocr_env python app.py > /tmp/kyc_face.log 2>&1 &
    cd ..
    sleep 5
else
    echo "Face Recognition already running on port 5002"
fi

# Start Liveness Detection
if check_port 5003; then
    echo "Starting Liveness Detection (port 5003)..."
    cd liveness-server
    conda run -n ocr_env python liveness_api.py > /tmp/kyc_liveness.log 2>&1 &
    cd ..
    sleep 5
else
    echo "Liveness Detection already running on port 5003"
fi

# Start Frontend
if check_port 3000; then
    echo "Starting Frontend (port 3000)..."
    npm start > /tmp/kyc_frontend.log 2>&1 &
    sleep 3
else
    echo "Frontend already running on port 3000"
fi

echo ""
echo "============================================"
echo "  All servers started!"
echo "============================================"
echo ""
echo "Access the application at:"
echo "  http://localhost:3000"
echo ""
echo "API Endpoints:"
echo "  Backend:        http://localhost:5001/api"
echo "  Face Recognition: http://localhost:5002/api/face-recognition"
echo "  Liveness:       http://localhost:5003/api/liveness"
echo ""
echo "Log files:"
echo "  /tmp/kyc_backend.log"
echo "  /tmp/kyc_face.log"
echo "  /tmp/kyc_liveness.log"
echo "  /tmp/kyc_frontend.log"
echo ""
echo "Press Ctrl+C to stop all servers"
echo ""

wait
