# Quick Start Guide - KYC with Face Recognition

## ✅ Current Status

All servers are **RUNNING**:
- ✅ Frontend: http://localhost:3000
- ✅ Backend: http://localhost:5001
- ✅ Face Recognition: http://localhost:5002
- ✅ MongoDB: Running

## 🎯 What You Can Do Now

1. **Open your browser** → http://localhost:3000
2. **Complete the KYC flow:**
   - Access Bank Portal
   - Enter your details (Name, DOB, PAN, Phone)
   - Verify OTP
   - Accept consent
   - **NEW:** Complete Video KYC with face recognition
3. **View stored data** → Click "View Stored Data" button

## 🎥 Video KYC Process

When you reach the Video KYC step:

1. **Grant camera access** when prompted by browser
2. **Click "Start Verification"**
3. **Position your face** within the circular guide
4. **Click "Capture Reference"** to save your reference photo
5. **Wait ~20 seconds** while system performs 10 automatic checks
6. **View results** - You need 3+ matches to pass
7. **Complete** - Click "Complete KYC"

## 🔄 If You Need to Restart

### Restart All Servers:
```bash
# Stop all
lsof -ti:3000,5001,5002 | xargs kill -9

# Start all (from your project root)
cd "/path/to/your/clone/KYC 2"
./START_ALL_SERVERS.sh
```

### Restart Individual Services:

**Frontend only:**
```bash
cd "/path/to/your/clone/KYC 2"
npm start
```

**Backend only:**
```bash
cd "/path/to/your/clone/KYC 2/backend"
npm start
```

**Face Recognition only:**
```bash
cd "/path/to/your/clone/KYC 2/face-recognition-backend"
source venv/bin/activate
python app.py
```

## 📁 Important Files

- **VideoKYC Component:** `src/components/VideoKYC.js`
- **Face Recognition API:** `face-recognition-backend/app.py`
- **Backend API:** `backend/server.js`
- **App Flow:** `src/App.js`

## 🧪 Test Data

Use these sample values:
- **Name:** John Doe
- **DOB:** 1990-01-01
- **PAN:** ABCDE1234F
- **Phone:** 9876543210
- **OTP:** Check terminal logs for OTP

## 💡 Tips

1. **Good lighting** - Sit facing a light source
2. **Steady camera** - Keep your device stable
3. **Face centered** - Position face within the circle
4. **Remove obstructions** - No masks, sunglasses, or hats
5. **Look at camera** - Face the camera directly

## 🐛 Common Issues

**Camera not working?**
- Check browser permissions (click lock icon in address bar)
- Close other apps using camera (Zoom, Skype, etc.)

**Face not detected?**
- Improve lighting
- Move closer to camera
- Remove face coverings

**Connection errors?**
- Verify all servers are running: `lsof -ti:3000,5001,5002`
- Check MongoDB: `brew services list | grep mongodb`

## 📊 Viewing Results

1. Click **"View Stored Data"** button (top-right)
2. See all KYC submissions with video verification status
3. Check `videoKYCCompleted` field
4. Review `videoKYCData` for match statistics

## 🔐 Security Note

This is a **development setup**. For production:
- Enable HTTPS
- Add authentication
- Implement rate limiting
- Encrypt stored images
- Add liveness detection

---

## 🎉 You're All Set!

Your KYC application with face recognition is ready to use. Open http://localhost:3000 and start testing!

