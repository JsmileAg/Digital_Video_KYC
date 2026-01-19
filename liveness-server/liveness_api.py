# TensorFlow must be imported first to avoid DeepFace import errors  
import tensorflow as tf
import random
import cv2
import imutils
import sys
import os
import base64
import numpy as np
from flask import Flask, request, jsonify
from flask_cors import CORS
import time

app = Flask(__name__)
CORS(app)

# Add liveness detection path (organized under external_deps)
LIVENESS_PATH = '/Users/jigyasaagrawal/Documents/Integration/external_deps/face_liveness_detection-Anti-spoofing-master'
sys.path.append(LIVENESS_PATH)

# Save original directory and change to liveness directory
original_dir = os.getcwd()
os.chdir(LIVENESS_PATH)

# Now import liveness modules
import f_liveness_detection
import questions

# Return to original directory
os.chdir(original_dir)

# Sessions
liveness_sessions = {}
COUNTER, TOTAL = 0, 0

class LivenessSession:
    def __init__(self, session_id, phone_number):
        self.session_id = session_id
        self.phone_number = phone_number
        self.current_question = None
        self.counter_ok_questions = 0
        self.counter_ok_consecutives = 0
        self.limit_consecutives = 3
        self.limit_questions = 3  # 3 questions instead of 12
        self.counter_try = 0
        self.limit_try = 50
        self.blink_counter = 0
        self.blink_total = 0
        self.completed = False

def decode_base64_image(base64_string):
    """Decode base64 image"""
    try:
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]
        img_data = base64.b64decode(base64_string)
        nparr = np.frombuffer(img_data, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        return img
    except Exception as e:
        print(f"Error decoding: {e}")
        return None

@app.route('/api/liveness/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'OK',
        'message': 'Liveness Detection API running'
    })

@app.route('/api/liveness/start-session', methods=['POST'])
def start_liveness_session():
    """Start liveness session"""
    try:
        data = request.json
        phone_number = data.get('phoneNumber')
        
        if not phone_number:
            return jsonify({'error': 'Phone number required'}), 400
        
        session_id = f"LIVENESS_{phone_number}_{int(time.time())}"
        session = LivenessSession(session_id, phone_number)
        liveness_sessions[session_id] = session
        
        # First question
        index_question = random.randint(0, 3)
        session.current_question = questions.question_bank(index_question)
        
        print(f"✅ Liveness session started: {session_id}, question: {session.current_question}")
        
        return jsonify({
            'success': True,
            'sessionId': session_id,
            'question': session.current_question,
            'message': f'Please {session.current_question}'
        })
    
    except Exception as e:
        print(f"Error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500

@app.route('/api/liveness/check', methods=['POST'])
def check_liveness():
    """Check liveness"""
    try:
        data = request.json
        session_id = data.get('sessionId')
        image_data = data.get('image')
        
        if not session_id or session_id not in liveness_sessions:
            print(f"❌ Invalid session: {session_id}, available sessions: {list(liveness_sessions.keys())}")
            return jsonify({'error': 'Invalid session'}), 400
        
        session = liveness_sessions[session_id]
        
        img = decode_base64_image(image_data)
        if img is None:
            return jsonify({'error': 'Invalid image'}), 400
        
        # Prepare image like original - resize and flip (webcam images are mirrored)
        img = imutils.resize(img, width=720)
        img = cv2.flip(img, 1)  # Flip horizontally like webcam
        
        # Detect liveness
        TOTAL_0 = session.blink_total
        out_model = f_liveness_detection.detect_liveness(img, session.blink_counter, TOTAL_0)
        
        session.blink_total = out_model['total_blinks']
        session.blink_counter = out_model['count_blinks_consecutives']
        
        dif_blink = session.blink_total - TOTAL_0
        blinks_up = 1 if dif_blink > 0 else 0
        
        # Debug: Log what's being detected
        print(f"🔍 Check [{session.counter_try+1}]: Q='{session.current_question}' | "
              f"Face: {len(out_model.get('box_face_frontal', []))} | "
              f"Emotion: {out_model.get('emotion', [])} | "
              f"Orientation: {out_model.get('orientation', [])} | "
              f"Blinks: {blinks_up}", flush=True)
        
        # Check challenge
        challenge_res = questions.challenge_result(session.current_question, out_model, blinks_up)
        
        session.counter_try += 1
        
        # Debug: Log challenge result
        print(f"📊 Challenge result: {challenge_res} | Consecutives: {session.counter_ok_consecutives}/{session.limit_consecutives} | "
              f"Questions: {session.counter_ok_questions}/{session.limit_questions}", flush=True)
        
        if challenge_res == "pass":
            session.counter_ok_consecutives += 1
            if session.counter_ok_consecutives == session.limit_consecutives:
                session.counter_ok_questions += 1
                session.counter_try = 0
                session.counter_ok_consecutives = 0
                
                if session.counter_ok_questions >= session.limit_questions:
                    session.completed = True
                    return jsonify({
                        'success': True,
                        'passed': True,
                        'completed': True,
                        'message': 'Liveness successful!'
                    })
                else:
                    index_question = random.randint(0, 3)
                    session.current_question = questions.question_bank(index_question)
                    return jsonify({
                        'success': True,
                        'passed': True,
                        'completed': False,
                        'question': session.current_question,
                        'message': f'✓ Correct! Please {session.current_question}'
                    })
        
        elif challenge_res == "fail":
            return jsonify({
                'success': True,
                'passed': False,
                'completed': False,
                'message': f'✗ Please {session.current_question}'
            })
        
        elif session.counter_try >= session.limit_try:
            session.completed = True
            return jsonify({
                'success': True,
                'passed': False,
                'completed': True,
                'message': 'Liveness check failed'
            })
        
        return jsonify({
            'success': True,
            'passed': False,
            'completed': False,
            'message': f'Please {session.current_question}'
        })
    
    except Exception as e:
        print(f"Error in check_liveness: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    import sys
    # Force unbuffered output
    sys.stdout.flush()
    sys.stderr.flush()
    
    print("=" * 60, flush=True)
    print("🤖 Liveness Detection API Starting...", flush=True)
    print("=" * 60, flush=True)
    print("📁 Using: face_liveness_detection-Anti-spoofing-master", flush=True)
    print("🌐 Server: http://localhost:5003", flush=True)
    print("=" * 60, flush=True)
    app.run(host='0.0.0.0', port=5003, debug=False, threaded=True)

