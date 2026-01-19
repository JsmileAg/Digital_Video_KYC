#!/bin/bash

echo "🧪 FULL KYC FLOW TEST"
echo "===================="
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

PASSED=0
FAILED=0

test_step() {
    local name=$1
    local command=$2
    
    echo -n "Testing $name... "
    if eval "$command" > /dev/null 2>&1; then
        echo -e "${GREEN}✓ PASSED${NC}"
        ((PASSED++))
        return 0
    else
        echo -e "${RED}✗ FAILED${NC}"
        ((FAILED++))
        return 1
    fi
}

echo "Step 1: Backend Health"
test_step "Backend API" "curl -s http://localhost:5001/api/health | grep -q OK"
echo ""

echo "Step 2: Create KYC Record"
KYC_RESPONSE=$(curl -s -X POST http://localhost:5001/api/kyc \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","dob":"1990-01-01","panCard":"TEST1234A","phoneNumber":"9999999999"}')
echo "$KYC_RESPONSE" | python3 -m json.tool | head -5
if echo "$KYC_RESPONSE" | grep -q "success"; then
    echo -e "${GREEN}✓ KYC Created${NC}"
    ((PASSED++))
else
    echo -e "${RED}✗ KYC Creation Failed${NC}"
    ((FAILED++))
fi
echo ""

echo "Step 3: Send OTP"
OTP_RESPONSE=$(curl -s -X POST http://localhost:5001/api/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber":"9999999999"}')
echo "$OTP_RESPONSE" | python3 -m json.tool | head -5
if echo "$OTP_RESPONSE" | grep -q "success"; then
    echo -e "${GREEN}✓ OTP Sent${NC}"
    ((PASSED++))
else
    echo -e "${RED}✗ OTP Send Failed${NC}"
    ((FAILED++))
fi
echo ""

echo "Step 4: Face Recognition Session"
FACE_RESPONSE=$(curl -s -X POST http://localhost:5002/api/face-recognition/start-session \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber":"9999999999"}')
echo "$FACE_RESPONSE" | python3 -m json.tool | head -3
if echo "$FACE_RESPONSE" | grep -q "sessionId"; then
    echo -e "${GREEN}✓ Face Session Created${NC}"
    ((PASSED++))
else
    echo -e "${RED}✗ Face Session Failed${NC}"
    ((FAILED++))
fi
echo ""

echo "Step 5: Frontend Accessibility"
test_step "Frontend" "curl -s -o /dev/null -w '%{http_code}' http://localhost:3000 | grep -q '200\|301\|302'"
echo ""

echo "===================="
echo "Test Summary:"
echo -e "${GREEN}Passed: $PASSED${NC}"
echo -e "${RED}Failed: $FAILED${NC}"
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}✅ All backend tests passed!${NC}"
    exit 0
else
    echo -e "${YELLOW}⚠️  Some tests failed. Check the errors above.${NC}"
    exit 1
fi
