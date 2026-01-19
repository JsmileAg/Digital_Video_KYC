#!/bin/bash

echo "Starting All Integrated KYC Servers"
echo "===================================="

cd "$(dirname "$0")"

# Function to check ports
check_port() {
    if lsof -Pi :$1 -sTCP:LISTEN -t >/dev/null ; then
        echo "Port $1 already in use"
        return 1
    else
        return 0
    fi
}

# Start backend
if check_port 5001; then
    cd backend
    npm start > /tmp/kyc_backend.log 2>&1 &
    echo "Backend started on port 5001"
    cd ..
    sleep 2
fi

# Start face recognition using ocr_env
if check_port 5002; then
    cd face-recognition-backend
    eval "$(conda shell.bash hook)"
    conda activate ocr_env
    python app.py > /tmp/kyc_face.log 2>&1 &
    echo "Face Recognition started on port 5002"
    conda deactivate
    cd ..
    sleep 3
fi

# Start liveness using ocr_env  
if check_port 5003; then
    cd liveness-server
    eval "$(conda shell.bash hook)"
    conda activate ocr_env
    python liveness_api.py > /tmp/kyc_liveness.log 2>&1 &
    echo "Liveness started on port 5003"
    conda deactivate
    cd ..
    sleep 3
fi

# Start frontend
if check_port 3000; then
    npm start > /tmp/kyc_frontend.log 2>&1 &
    echo "Frontend started on port 3000"
fi

echo ""
echo "All servers started!"
echo "Frontend: http://localhost:3000"
echo "Backend: http://localhost:5001"
echo "Face: http://localhost:5002"
echo "Liveness: http://localhost:5003"
echo ""
echo "Logs: /tmp/kyc_*.log"

wait

