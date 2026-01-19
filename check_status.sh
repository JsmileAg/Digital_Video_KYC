#!/bin/bash

echo "🔍 KYC System Status Check"
echo "================================"
echo ""

# Check MongoDB
echo "📊 MongoDB:"
if brew services list | grep mongodb-community | grep started > /dev/null; then
    echo "   ✅ Running"
else
    echo "   ❌ Not running"
    echo "   → Start with: brew services start mongodb/brew/mongodb-community@7.0"
fi
echo ""

# Check Backend (Port 5001)
echo "🔧 Backend API (Port 5001):"
if lsof -Pi :5001 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo "   ✅ Running"
    PID=$(lsof -ti:5001)
    echo "   → PID: $PID"
else
    echo "   ❌ Not running"
    echo "   → Start with: cd backend && npm start"
fi
echo ""

# Check Face Recognition (Port 5002)
echo "👤 Face Recognition (Port 5002):"
if lsof -Pi :5002 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo "   ✅ Running"
    PID=$(lsof -ti:5002)
    echo "   → PID: $PID"
    
    # Try to check health endpoint
    if command -v curl >/dev/null 2>&1; then
        HEALTH=$(curl -s http://localhost:5002/api/face-recognition/health 2>/dev/null)
        if [ ! -z "$HEALTH" ]; then
            echo "   → Health: OK"
        fi
    fi
else
    echo "   ❌ Not running"
    echo "   → Start with: cd face-recognition-backend && source venv/bin/activate && python app.py"
fi
echo ""

# Check Frontend (Port 3000)
echo "🌐 Frontend (Port 3000):"
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo "   ✅ Running"
    PID=$(lsof -ti:3000)
    echo "   → PID: $PID"
else
    echo "   ❌ Not running"
    echo "   → Start with: npm start"
fi
echo ""

echo "================================"
echo ""

# Summary
RUNNING=0
if brew services list | grep mongodb-community | grep started > /dev/null; then
    ((RUNNING++))
fi
if lsof -Pi :5001 -sTCP:LISTEN -t >/dev/null 2>&1; then
    ((RUNNING++))
fi
if lsof -Pi :5002 -sTCP:LISTEN -t >/dev/null 2>&1; then
    ((RUNNING++))
fi
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
    ((RUNNING++))
fi

if [ $RUNNING -eq 4 ]; then
    echo "✅ All services running! ($RUNNING/4)"
    echo "🎉 Open http://localhost:3000 to use the app"
else
    echo "⚠️  Some services not running ($RUNNING/4)"
    echo "💡 Use ./START_ALL_SERVERS.sh to start all services"
fi

echo ""

