#!/bin/bash

echo "🚀 Starting KYC Application - All Services"
echo "=========================================="

# Function to check if port is in use
check_port() {
    if lsof -Pi :$1 -sTCP:LISTEN -t >/dev/null ; then
        echo "⚠️  Port $1 is already in use"
        return 1
    else
        return 0
    fi
}

# Check MongoDB
echo "📊 Checking MongoDB..."
if brew services list | grep mongodb-community | grep started > /dev/null; then
    echo "✅ MongoDB is running"
else
    echo "🔄 Starting MongoDB..."
    brew services start mongodb/brew/mongodb-community@7.0
fi

# Start Backend Server (Port 5001)
echo ""
echo "🔧 Starting Backend Server (Port 5001)..."
cd "$(dirname "$0")/backend"
if check_port 5001; then
    npm start &
    BACKEND_PID=$!
    echo "✅ Backend Server started (PID: $BACKEND_PID)"
else
    echo "❌ Backend port 5001 already in use"
fi

# Start Face Recognition Server (Port 5002)
echo ""
echo "👤 Starting Face Recognition Server (Port 5002)..."
cd "$(dirname "$0")/face-recognition-backend"
if [ ! -d "venv" ]; then
    echo "⚠️  Virtual environment not found. Please run setup.sh first"
    echo "   cd face-recognition-backend && chmod +x setup.sh && ./setup.sh"
else
    if check_port 5002; then
        source venv/bin/activate
        python app.py &
        FACE_PID=$!
        echo "✅ Face Recognition Server started (PID: $FACE_PID)"
        sleep 2
    else
        echo "❌ Face Recognition port 5002 already in use"
    fi
fi

# Start Liveness Server (Port 5003)
echo ""
echo "🤖 Starting Liveness Detection Server (Port 5003)..."
cd "$(dirname "$0")/liveness-server"
if check_port 5003; then
    python liveness_api.py &
    LIVENESS_PID=$!
    echo "✅ Liveness Server started (PID: $LIVENESS_PID)"
    sleep 2
else
    echo "❌ Liveness port 5003 already in use"
fi

# Start Frontend (Port 3000)
echo ""
echo "🌐 Starting Frontend (Port 3000)..."
cd "$(dirname "$0")"
if check_port 3000; then
    npm start &
    FRONTEND_PID=$!
    echo "✅ Frontend started (PID: $FRONTEND_PID)"
else
    echo "❌ Frontend port 3000 already in use"
fi

echo ""
echo "=========================================="
echo "✅ All services started successfully!"
echo ""
echo "📍 Service URLs:"
echo "   Frontend:          http://localhost:3000"
echo "   Backend API:       http://localhost:5001/api"
echo "   Face Recognition:  http://localhost:5002/api/face-recognition"
echo "   Liveness API:      http://localhost:5003/api/liveness"
echo ""
echo "To stop all services, press Ctrl+C"
echo ""

# Wait for all background processes
wait

