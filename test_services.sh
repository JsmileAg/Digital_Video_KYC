#!/bin/bash

echo "🧪 Testing KYC System Services"
echo "=============================="
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

PASSED=0
FAILED=0

# Test function
test_endpoint() {
    local name=$1
    local url=$2
    local method=${3:-GET}
    local data=$4
    
    echo -n "Testing $name... "
    
    if [ "$method" = "POST" ] && [ -n "$data" ]; then
        response=$(curl -s -w "\n%{http_code}" -X POST -H "Content-Type: application/json" -d "$data" "$url" 2>/dev/null)
    else
        response=$(curl -s -w "\n%{http_code}" "$url" 2>/dev/null)
    fi
    
    http_code=$(echo "$response" | tail -n1)
    body=$(echo "$response" | sed '$d')
    
    if [ "$http_code" = "200" ] || [ "$http_code" = "201" ]; then
        echo -e "${GREEN}✓ PASSED${NC} (HTTP $http_code)"
        ((PASSED++))
        return 0
    else
        echo -e "${RED}✗ FAILED${NC} (HTTP $http_code)"
        echo "  Response: $body"
        ((FAILED++))
        return 1
    fi
}

# Test 1: Backend Health Check
echo "1. Backend API Health Check"
test_endpoint "Backend Health" "http://localhost:5001/api/health"
echo ""

# Test 2: Face Recognition Health Check
echo "2. Face Recognition Health Check"
test_endpoint "Face Recognition Health" "http://localhost:5002/api/face-recognition/health"
echo ""

# Test 3: Liveness Health Check
echo "3. Liveness Detection Health Check"
test_endpoint "Liveness Health" "http://localhost:5003/api/liveness/health"
echo ""

# Test 4: Frontend Check
echo "4. Frontend Check"
echo -n "Testing Frontend... "
if curl -s -o /dev/null -w "%{http_code}" http://localhost:3000 | grep -q "200\|301\|302"; then
    echo -e "${GREEN}✓ PASSED${NC}"
    ((PASSED++))
else
    echo -e "${RED}✗ FAILED${NC}"
    ((FAILED++))
fi
echo ""

# Test 5: Start Face Recognition Session
echo "5. Face Recognition Session Creation"
test_data='{"phoneNumber": "9876543210"}'
test_endpoint "Start Session" "http://localhost:5002/api/face-recognition/start-session" "POST" "$test_data"
echo ""

# Test 6: Send OTP
echo "6. OTP Service"
test_data='{"phoneNumber": "9876543210"}'
test_endpoint "Send OTP" "http://localhost:5001/api/send-otp" "POST" "$test_data"
echo ""

# Test 7: Create KYC Record
echo "7. KYC Record Creation"
test_data='{
  "name": "Test User",
  "dob": "1990-01-01",
  "panCard": "ABCDE1234F",
  "phoneNumber": "9876543210"
}'
test_endpoint "Create KYC" "http://localhost:5001/api/kyc" "POST" "$test_data"
echo ""

# Test 8: Get KYC Records
echo "8. Get KYC Records"
test_endpoint "Get KYC List" "http://localhost:5001/api/kyc"
echo ""

# Summary
echo "=============================="
echo "Test Summary:"
echo -e "${GREEN}Passed: $PASSED${NC}"
echo -e "${RED}Failed: $FAILED${NC}"
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}✅ All tests passed! System is working correctly.${NC}"
    exit 0
else
    echo -e "${YELLOW}⚠️  Some tests failed. Please check the services.${NC}"
    exit 1
fi
