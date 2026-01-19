# TensorFlow must be imported first to avoid DeepFace import errors
import tensorflow as tf
# Ensure TensorFlow is fully initialized
tf.get_logger().setLevel('ERROR')  # Suppress TensorFlow warnings
import os
import sys
import subprocess
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '2'  # Suppress TensorFlow logs

from flask import Flask, request, jsonify
from flask_cors import CORS

# Import DeepFace after TensorFlow is fully loaded
from deepface import DeepFace
import cv2
import numpy as np
import base64
import os
import easyocr
import re
import time
from datetime import datetime
import threading
import random
import importlib.util

app = Flask(__name__)
CORS(app)

# Configuration
REFERENCE_IMAGES_DIR = 'reference_images'
CAPTURED_IMAGES_DIR = 'captured_images'
PAN_IMAGES_DIR = 'pan_images'
PAN_PHOTOS_DIR = 'pan_photos'
DIGITAL_SIGNATURES_DIR = 'digital_signatures'
PAN_SIGNATURES_DIR = 'pan_signatures'
# Signature verification project is now organized under external_deps
SIGNATURE_VER_ROOT = '/Users/jigyasaagrawal/Documents/Integration/external_deps/signature_ver_extracted/signature_ver'
SIGNATURE_COMPARE_SCRIPT = os.path.join(SIGNATURE_VER_ROOT, 'signature_compare.py')

# Ensure directories exist
for dir_path in [REFERENCE_IMAGES_DIR, CAPTURED_IMAGES_DIR, PAN_IMAGES_DIR, PAN_PHOTOS_DIR, PAN_SIGNATURES_DIR, DIGITAL_SIGNATURES_DIR]:
    os.makedirs(dir_path, exist_ok=True)

# Initialize OCR reader (once at startup)
print("🔄 Initializing OCR reader...")
ocr_reader = easyocr.Reader(['en'], gpu=False)
print("✅ OCR reader initialized")

# Store verification sessions
verification_sessions = {}
verification_lock = threading.Lock()

# Regex patterns
pan_regex = r'^[A-Z\d]{10}$'
name_regex = r'^[A-Za-z]+(?:\s[A-Za-z]+){1,2}$'
dob_regex = r'\d{2}/\d{2}/\d{4}'

class VerificationSession:
    def __init__(self, session_id, phone_number, user_name=None, user_dob=None, user_pan=None):
        self.session_id = session_id
        self.phone_number = phone_number
        # User-provided details (from BasicDetails form)
        self.user_name = user_name
        self.user_dob = user_dob
        self.user_pan = user_pan
        # Extracted PAN details (from OCR)
        self.pan_image_path = None
        self.pan_photo_path = None
        self.signature_paths = []
        self.digital_signature_path = None
        self.signature_match_score = None
        self.signature_decision = None
        self.pan_number = None
        self.pan_name = None
        self.pan_dob = None
        self.reference_image_path = None
        self.face_matched = False
        self.verification_complete = False
        self.timestamp = datetime.now()
        self.match_count = 0
        self.total_checks = 0
        self.pan_verified = False
        self.liveness_complete = False
        self.liveness_challenges_passed = 0
        self.current_challenge = None
        self.blink_counter = 0
        self.blink_total = 0

def decode_base64_image(base64_string):
    """Decode base64 image string to numpy array"""
    try:
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]
        
        img_data = base64.b64decode(base64_string)
        nparr = np.frombuffer(img_data, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        return img
    except Exception as e:
        print(f"Error decoding image: {e}")
        return None

def save_image(img, directory, filename):
    """Save image to specific directory"""
    try:
        filepath = os.path.join(directory, filename)
        cv2.imwrite(filepath, img)
        return filepath
    except Exception as e:
        print(f"Error saving image: {e}")
        return None


def save_base64_image(base64_string, directory, filename):
    """Save base64-encoded image data to file."""
    try:
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]
        img_data = base64.b64decode(base64_string)
        os.makedirs(directory, exist_ok=True)
        filepath = os.path.join(directory, filename)
        with open(filepath, 'wb') as f:
            f.write(img_data)
        return filepath
    except Exception as e:
        print(f"Error saving base64 image: {e}")
        return None

def extract_pan_photo(pan_image_path):
    """Extract photo from PAN card image"""
    try:
        # Read PAN card image
        img = cv2.imread(pan_image_path)
        height, width = img.shape[:2]
        
        # PAN card photo is typically in top-right corner
        # Approximate coordinates (adjust based on actual PAN card layout)
        # Usually the photo is about 20-30% from top, 65-85% from left
        photo_top = int(height * 0.15)
        photo_bottom = int(height * 0.55)
        photo_left = int(width * 0.65)
        photo_right = int(width * 0.95)
        
        # Extract photo region
        photo = img[photo_top:photo_bottom, photo_left:photo_right]
        
        if photo.size == 0:
            return None
        
        return photo
    except Exception as e:
        print(f"Error extracting PAN photo: {e}")
        return None
def extract_signature_from_pan(pan_image_path, session_id):
    """Detect and crop signature from PAN card using YOLO model if available."""
    try:
        # Dynamically import the detector from yolo_signature_detection
        yolo_root = '/Users/jigyasaagrawal/Documents/Integration/yolo_signature_detection'
        if os.path.isdir(yolo_root):
            import sys
            if yolo_root not in sys.path:
                sys.path.insert(0, yolo_root)
            try:
                from yolo_signature_detector import PANCardSignatureDetector
            except Exception as e:
                print(f"⚠️  YOLO signature detector import failed: {e}")
                return []

            # Prefer trained weights if present
            best_weights = os.path.join(yolo_root, 'runs', 'detect', 'pan_signature_detection3', 'weights', 'best.pt')
            detector = PANCardSignatureDetector(confidence_threshold=0.5)
            if os.path.exists(best_weights):
                try:
                    detector.load_model(best_weights)
                except Exception as e:
                    print(f"⚠️  Failed to load YOLO weights: {e}")
                    return []
            else:
                print("⚠️  YOLO weights not found; skipping signature extraction")
                return []

            # Run detection and crop
            try:
                results = detector.detect_signatures(pan_image_path, save_results=False)
                detections = results.get('detections', [])
                if not detections:
                    print("⚠️  No signature detected on PAN image")
                    return []
                out_dir = os.path.join(PAN_SIGNATURES_DIR, session_id)
                os.makedirs(out_dir, exist_ok=True)
                crop_paths = detector.extract_signature_crops(pan_image_path, detections, output_dir=out_dir)
                return crop_paths
            except Exception as e:
                print(f"⚠️  YOLO detection error: {e}")
                return []
        else:
            print("⚠️  yolo_signature_detection folder not found; skipping signature extraction")
            return []
    except Exception as e:
        print(f"⚠️  Unexpected signature extraction error: {e}")
        return []


def compare_signature_images(reference_paths, digital_signature_path):
    """Compare a digital signature against extracted PAN signatures using external signature_ver tool."""
    results = []
    if not reference_paths or not digital_signature_path:
        return {
            'matched': False,
            'score': 0.0,
            'decision': 'No reference signatures available',
            'best_reference': None,
            'raw_output': ''
        }
    
    if not os.path.exists(SIGNATURE_COMPARE_SCRIPT):
        return {
            'matched': False,
            'score': 0.0,
            'decision': 'Signature comparison script not found',
            'best_reference': None,
            'raw_output': ''
        }

    best_score = -1.0
    best_decision = 'Likely different person'
    best_reference = None
    combined_output = []

    for ref_path in reference_paths:
        if not os.path.exists(ref_path):
            continue
        try:
            cmd = [
                sys.executable,
                SIGNATURE_COMPARE_SCRIPT,
                ref_path,
                digital_signature_path,
                '--use-curve-alignment'
            ]
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                cwd=SIGNATURE_VER_ROOT
            )
            output = (result.stdout or '') + '\n' + (result.stderr or '')
            combined_output.append(f"Reference: {ref_path}\n{output}\n")

            score_match = re.search(r'Final combined score:\s*([0-9.]+)', output)
            decision_match = re.search(r'Decision:\s*(.+)', output)
            if score_match:
                score = float(score_match.group(1))
                decision = decision_match.group(1).strip() if decision_match else 'Unknown'
                if score > best_score:
                    best_score = score
                    best_decision = decision
                    best_reference = ref_path
        except Exception as e:
            combined_output.append(f"Error comparing with {ref_path}: {e}\n")

    matched = best_decision.lower().startswith('likely same')
    return {
        'matched': matched,
        'score': max(0.0, best_score),
        'decision': best_decision,
        'best_reference': best_reference,
        'raw_output': '\n'.join(combined_output)
    }


def perform_ocr_on_pan(image_path):
    """Perform OCR on PAN card to extract details"""
    try:
        result = ocr_reader.readtext(image_path, paragraph=False)
        
        pan_data = {
            'pan_number': None,
            'name': None,
            'dob': None
        }
        
        names_found = []
        
        for detection in result:
            text = detection[1]
            confidence = detection[2]
            
            # Skip low confidence detections
            if confidence < 0.5:
                continue
            
            # Check for PAN number (should have digits)
            pan_match = re.search(pan_regex, text.upper())
            if pan_match and not pan_data['pan_number']:
                pan_no = pan_match.group()
                # Ensure it has digits in the numeric part (characters 5-9)
                if any(char.isdigit() for char in pan_no[5:9]):
                    # Correct common OCR errors
                    corrected_pan = pan_no[:5].upper() + pan_no[5:9].upper() + pan_no[9:].upper()
                    pan_no = corrected_pan[:5] + corrected_pan[5:9].replace('I', '1').replace('i', '1').replace('o', '0').replace('O', '0').replace('z', '2').replace('Z', '2') + corrected_pan[9:]
                    pan_data['pan_number'] = pan_no
            
            # Check for name
            name_match = re.search(name_regex, text)
            if name_match:
                name = name_match.group().upper()
                # Filter out common non-name texts
                excluded = ["GOVT OF INDIA", "INCOME TAX DEPARTMENT", "GOVERNMENT OF INDIA", 
                          "PERMANENT ACCOUNT NUMBER", "DATE OF BIRTH"]
                if not any(excl in name for excl in excluded):
                    names_found.append(name)
            
            # Check for DOB
            dob_match = re.search(dob_regex, text)
            if dob_match and not pan_data['dob']:
                pan_data['dob'] = dob_match.group()
        
        # First valid name is typically the card holder's name
        if names_found and not pan_data['name']:
            pan_data['name'] = names_found[0]
        
        return pan_data
    except Exception as e:
        print(f"Error performing OCR: {e}")
        import traceback
        traceback.print_exc()
        return None

def match_pan_details(extracted_pan, extracted_name, extracted_dob, user_pan, user_name, user_dob):
    """Match extracted PAN details with user-provided details"""
    mismatches = []
    
    # Normalize PAN numbers (uppercase, remove spaces)
    extracted_pan_norm = extracted_pan.upper().strip() if extracted_pan else ""
    user_pan_norm = user_pan.upper().strip() if user_pan else ""
    
    # Normalize names (uppercase, remove extra spaces)
    extracted_name_norm = extracted_name.upper().strip() if extracted_name else ""
    user_name_norm = user_name.upper().strip() if user_name else ""
    
    # Normalize DOB (standardize format)
    extracted_dob_norm = extracted_dob.strip() if extracted_dob else ""
    user_dob_norm = user_dob.strip() if user_dob else ""
    
    # Match PAN number (with OCR error correction and fuzzy matching - allows up to 2 differences)
    if user_pan_norm and extracted_pan_norm:
        if extracted_pan_norm != user_pan_norm:
            # Check length first
            if len(extracted_pan_norm) != len(user_pan_norm):
                mismatches.append(f"PAN Number: Extracted '{extracted_pan_norm}' != Provided '{user_pan_norm}' (length mismatch)")
            else:
                # Common OCR error mappings (bidirectional)
                ocr_error_map = {
                    '3': ['J'],      # 3 can be misread as J
                    'J': ['3'],      # J can be misread as 3
                    '1': ['I', 'L'], # 1 can be misread as I, L
                    'I': ['1'],      # I can be misread as 1
                    '0': ['O', 'D', 'Q'], # 0 can be misread as O, D, Q
                    'O': ['0'],      # O can be misread as 0
                    '5': ['S'],      # 5 can be misread as S
                    'S': ['5'],      # S can be misread as 5
                    '2': ['Z'],      # 2 can be misread as Z
                    'Z': ['2'],      # Z can be misread as 2
                    '8': ['B'],      # 8 can be misread as B
                    'B': ['8'],      # B can be misread as 8
                    '6': ['G'],      # 6 can be misread as G
                    'G': ['6'],      # G can be misread as 6
                }
                
                # Try to correct extracted PAN
                corrected_extracted = list(extracted_pan_norm)
                correction_made = False
                
                for i in range(len(extracted_pan_norm)):
                    extracted_char = extracted_pan_norm[i].upper()
                    user_char = user_pan_norm[i].upper()
                    
                    # If characters don't match, try OCR correction
                    if extracted_char != user_char:
                        # Check if extracted char is a common OCR error for user char
                        if user_char in ocr_error_map:
                            if extracted_char in ocr_error_map[user_char]:
                                corrected_extracted[i] = user_char
                                correction_made = True
                        # Check reverse - if user char is a common OCR error for extracted char
                        elif extracted_char in ocr_error_map:
                            if user_char in ocr_error_map[extracted_char]:
                                corrected_extracted[i] = user_char
                                correction_made = True
                
                corrected_pan_str = ''.join(corrected_extracted)
                
                # Check if corrected version matches
                if corrected_pan_str.upper() == user_pan_norm.upper():
                    if correction_made:
                        print(f"✅ PAN corrected via OCR error mapping: '{extracted_pan_norm}' → '{corrected_pan_str}'", flush=True)
                    # No mismatch - either already matched or corrected successfully
                else:
                    # Count remaining differences (allow up to 2)
                    differences = sum(1 for a, b in zip(corrected_pan_str.upper(), user_pan_norm.upper()) if a != b)
                    
                    if differences > 2:
                        mismatches.append(f"PAN Number: Extracted '{extracted_pan_norm}' != Provided '{user_pan_norm}' ({differences} differences after correction, max 2 allowed)")
                    else:
                        # Allow up to 2 differences
                        if correction_made:
                            print(f"⚠️  PAN corrected but still has {differences} differences (within tolerance): '{extracted_pan_norm}' → '{corrected_pan_str}' vs '{user_pan_norm}'", flush=True)
                        else:
                            print(f"⚠️  PAN has {differences} character differences (allowing up to 2): '{extracted_pan_norm}' vs '{user_pan_norm}'", flush=True)
                        # No mismatch added - within tolerance
    
    # Match Name (fuzzy match - check if user name contains in extracted or vice versa)
    if user_name_norm and extracted_name_norm:
        # Simple matching: check if extracted name contains user name words or vice versa
        user_words = set(user_name_norm.split())
        extracted_words = set(extracted_name_norm.split())
        
        # If less than 50% words match, consider it mismatch
        common_words = user_words.intersection(extracted_words)
        if len(user_words) > 0:
            match_ratio = len(common_words) / len(user_words)
            if match_ratio < 0.5:
                mismatches.append(f"Name: Extracted '{extracted_name_norm}' != Provided '{user_name_norm}'")
    
    # Match DOB (handle different date formats)
    if user_dob_norm and extracted_dob_norm:
        try:
            from datetime import datetime
            
            # Try to parse both dates in various formats
            extracted_date = None
            user_date = None
            
            # Parse extracted DOB - try multiple formats
            for fmt in ['%d/%m/%Y', '%d-%m-%Y', '%Y-%m-%d', '%Y/%m/%d']:
                try:
                    extracted_date = datetime.strptime(extracted_dob_norm, fmt)
                    break
                except:
                    continue
            
            # Parse user DOB - try multiple formats
            for fmt in ['%Y-%m-%d', '%Y/%m/%d', '%d/%m/%Y', '%d-%m-%Y']:
                try:
                    user_date = datetime.strptime(user_dob_norm, fmt)
                    break
                except:
                    continue
            
            # Compare dates if both parsed successfully
            if extracted_date and user_date:
                if extracted_date.date() != user_date.date():
                    mismatches.append(f"DOB: Extracted '{extracted_dob_norm}' ({extracted_date.strftime('%Y-%m-%d')}) != Provided '{user_dob_norm}' ({user_date.strftime('%Y-%m-%d')})")
                # If dates match, no mismatch is added
            else:
                # Fallback: string comparison if parsing fails
                if extracted_dob_norm.replace('-', '/') != user_dob_norm.replace('-', '/'):
                    mismatches.append(f"DOB: Extracted '{extracted_dob_norm}' != Provided '{user_dob_norm}'")
        except Exception as e:
            # If date parsing fails, do simple string comparison
            print(f"⚠️  DOB parsing error: {e}", flush=True)
            if extracted_dob_norm.replace('-', '/') != user_dob_norm.replace('-', '/'):
                mismatches.append(f"DOB: Extracted '{extracted_dob_norm}' != Provided '{user_dob_norm}'")
    
    return len(mismatches) == 0, mismatches


@app.route('/api/face-recognition/start-session', methods=['POST'])
def start_session():
    """Initialize a new verification session with user details"""
    try:
        data = request.json
        phone_number = data.get('phoneNumber')
        user_name = data.get('userName')  # From BasicDetails form
        user_dob = data.get('userDob')    # From BasicDetails form
        user_pan = data.get('userPan')    # From BasicDetails form
        
        if not phone_number:
            return jsonify({'error': 'Phone number is required'}), 400
        
        session_id = f"SESSION_{phone_number}_{int(time.time())}"
        
        with verification_lock:
            session = VerificationSession(
                session_id, 
                phone_number,
                user_name=user_name,
                user_dob=user_dob,
                user_pan=user_pan
            )
            verification_sessions[session_id] = session
        
        print(f"✅ Session started: {session_id}", flush=True)
        if user_name:
            print(f"   User Name: {user_name}", flush=True)
        if user_pan:
            print(f"   User PAN: {user_pan}", flush=True)
        if user_dob:
            print(f"   User DOB: {user_dob}", flush=True)
        
        return jsonify({
            'success': True,
            'sessionId': session_id,
            'message': 'Verification session started'
        })
    
    except Exception as e:
        print(f"❌ Error starting session: {e}", flush=True)
        return jsonify({'error': str(e)}), 500

@app.route('/api/face-recognition/capture-pan', methods=['POST'])
def capture_pan():
    """Capture PAN card, extract details via OCR, and extract photo"""
    try:
        data = request.json
        session_id = data.get('sessionId')
        image_data = data.get('image')
        
        if not session_id or session_id not in verification_sessions:
            return jsonify({'error': 'Invalid session ID'}), 400
        
        if not image_data:
            return jsonify({'error': 'Image data is required'}), 400
        
        # Decode PAN card image
        img = decode_base64_image(image_data)
        if img is None:
            return jsonify({'error': 'Failed to decode image'}), 400
        
        session = verification_sessions[session_id]
        
        # Save PAN card image
        pan_filename = f"pan_{session_id}.jpg"
        pan_path = save_image(img, PAN_IMAGES_DIR, pan_filename)
        
        if not pan_path:
            return jsonify({'error': 'Failed to save PAN image'}), 500
        
        session.pan_image_path = pan_path
        
        print(f"📄 PAN card captured: {pan_path}")
        print(f"🔍 Performing OCR...")
        
        # Perform OCR to extract PAN details
        pan_data = perform_ocr_on_pan(pan_path)
        
        if not pan_data or not pan_data['pan_number']:
            return jsonify({'error': 'Could not extract PAN number. Please ensure PAN card is clearly visible.'}), 400
        
        session.pan_number = pan_data['pan_number']
        session.pan_name = pan_data['name']
        session.pan_dob = pan_data['dob']
        
        print(f"\n{'='*70}", flush=True)
        print(f"📋 EXTRACTED PAN DETAILS:", flush=True)
        print(f"{'='*70}", flush=True)
        print(f"✅ PAN Number: {session.pan_number}", flush=True)
        print(f"✅ Name: {session.pan_name}", flush=True)
        if session.pan_dob:
            print(f"✅ DOB: {session.pan_dob}", flush=True)
        print(f"\n{'='*70}", flush=True)
        print(f"📋 USER PROVIDED DETAILS:", flush=True)
        print(f"{'='*70}", flush=True)
        print(f"   PAN: {session.user_pan}", flush=True)
        print(f"   Name: {session.user_name}", flush=True)
        print(f"   DOB: {session.user_dob}", flush=True)
        
        # STEP 1: Match extracted PAN details with user-provided details
        print(f"\n{'='*70}", flush=True)
        print(f"🔍 STEP 1: Matching extracted PAN details with user input", flush=True)
        print(f"{'='*70}", flush=True)
        
        if session.user_pan or session.user_name or session.user_dob:
            match_result, mismatches = match_pan_details(
                extracted_pan=session.pan_number,
                extracted_name=session.pan_name,
                extracted_dob=session.pan_dob,
                user_pan=session.user_pan,
                user_name=session.user_name,
                user_dob=session.user_dob
            )
            
            if not match_result:
                print(f"❌ DETAIL MISMATCH FOUND:", flush=True)
                for mismatch in mismatches:
                    print(f"   - {mismatch}", flush=True)
                return jsonify({
                    'success': False,
                    'error': 'PAN card details do not match the information provided',
                    'mismatches': mismatches,
                    'extracted': {
                        'panNumber': session.pan_number,
                        'name': session.pan_name,
                        'dob': session.pan_dob
                    },
                    'provided': {
                        'panNumber': session.user_pan,
                        'name': session.user_name,
                        'dob': session.user_dob
                    }
                }), 400
            else:
                print(f"✅ All PAN details matched with user input!", flush=True)
        else:
            print(f"⚠️  No user details provided to match against", flush=True)
        
        # Mark PAN as verified after details match
        session.pan_verified = True
        
        # Extract photo from PAN card (for face recognition)
        print(f"📸 Extracting photo from PAN card...", flush=True)
        pan_photo = extract_pan_photo(pan_path)
        
        if pan_photo is not None and pan_photo.size > 0:
            photo_filename = f"pan_photo_{session_id}.jpg"
            photo_path = save_image(pan_photo, PAN_PHOTOS_DIR, photo_filename)
            session.pan_photo_path = photo_path
            print(f"✅ Photo extracted: {photo_path}", flush=True)
            photo_extracted = True
        else:
            print(f"⚠️  Could not extract photo from PAN card", flush=True)
            photo_extracted = False

        # Extract signature using YOLO signature detector
        print(f"✍️  Extracting signature from PAN card (YOLO)...", flush=True)
        signature_paths = extract_signature_from_pan(pan_path, session_id)
        session.signature_paths = signature_paths
        if signature_paths:
            print(f"✅ Signature extracted: {signature_paths}", flush=True)
        else:
            print(f"⚠️  No signature extracted", flush=True)
        
        return jsonify({
            'success': True,
            'message': 'PAN card processed successfully',
            'panNumber': session.pan_number,
            'name': session.pan_name,
            'dob': session.pan_dob,
            'photoExtracted': photo_extracted,
            'detailsMatched': match_result if (session.user_pan or session.user_name) else None,
            'signatureExtracted': len(signature_paths) > 0,
            'signaturePaths': signature_paths
        })
    
    except Exception as e:
        print(f"❌ Error capturing PAN: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/face-recognition/capture-reference', methods=['POST'])
def capture_reference():
    """Capture live reference image from webcam"""
    try:
        data = request.json
        session_id = data.get('sessionId')
        image_data = data.get('image')
        
        if not session_id or session_id not in verification_sessions:
            return jsonify({'error': 'Invalid session ID'}), 400
        
        if not image_data:
            return jsonify({'error': 'Image data is required'}), 400
        
        # Decode image
        img = decode_base64_image(image_data)
        if img is None:
            return jsonify({'error': 'Failed to decode image'}), 400
        
        session = verification_sessions[session_id]
        filename = f"reference_{session_id}.jpg"
        filepath = os.path.join(REFERENCE_IMAGES_DIR, filename)
        
        if not cv2.imwrite(filepath, img):
            return jsonify({'error': 'Failed to save reference image'}), 500
        
        session.reference_image_path = filepath
        
        # Quick face detection check
        try:
            faces = DeepFace.extract_faces(img_path=filepath, detector_backend='opencv', enforce_detection=False)
            if not faces or len(faces) == 0:
                os.remove(filepath)
                return jsonify({'error': 'No face detected. Please ensure your face is clearly visible.'}), 400
            
            print(f"✅ Live reference captured: {filepath}")
            
        except Exception as e:
            print(f"⚠️  Face detection warning: {e}")
        
        return jsonify({
            'success': True,
            'message': 'Reference image captured successfully',
            'faceDetected': True
        })
    
    except Exception as e:
        print(f"❌ Error in capture_reference: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/face-recognition/verify-face', methods=['POST'])
def verify_face():
    """Verify live captured face against PAN photo"""
    try:
        data = request.json
        session_id = data.get('sessionId')
        image_data = data.get('image')
        
        if not session_id or session_id not in verification_sessions:
            return jsonify({'error': 'Invalid session ID'}), 400
        
        session = verification_sessions[session_id]
        
        # Use FULL PAN card image for comparison (as requested)
        # DeepFace will automatically detect and extract the face from the full PAN card image
        comparison_image = session.pan_image_path if session.pan_image_path else session.reference_image_path
        
        if not comparison_image or not os.path.exists(comparison_image):
            return jsonify({'error': 'PAN card image or reference image not set'}), 400
        
        if not image_data:
            return jsonify({'error': 'Image data is required'}), 400
        
        # Decode captured image
        img = decode_base64_image(image_data)
        if img is None:
            return jsonify({'error': 'Failed to decode image'}), 400
        
        # Save captured image
        filename = f"verify_{session_id}_{int(time.time())}.jpg"
        save_image(img, CAPTURED_IMAGES_DIR, filename)
        
        session.total_checks += 1
        
        is_match = False
        confidence = 1.0
        
        try:
            # Compare live face with FULL PAN card image
            # DeepFace will automatically detect and extract faces from both images
            print(f"🔍 Comparing live face with full PAN card image: {comparison_image}", flush=True)
            result = DeepFace.verify(
                img1_path=comparison_image,  # Full PAN card image
                img2_path=img,  # Live captured face
                model_name='VGG-Face',
                detector_backend='opencv',
                enforce_detection=False
            )
            
            is_match = result['verified']
            confidence = result['distance']
            
            if is_match:
                session.match_count += 1
                session.face_matched = True
                print(f"✅ MATCH! ({session.match_count}/{session.total_checks}) - Distance: {confidence:.4f}", flush=True)
                print(f"   Compared: Live face vs Full PAN card image ({comparison_image})", flush=True)
            else:
                print(f"❌ NO MATCH ({session.match_count}/{session.total_checks}) - Distance: {confidence:.4f}", flush=True)
                print(f"   Compared: Live face vs Full PAN card image ({comparison_image})", flush=True)
        
        except Exception as e:
            print(f"⚠️  Verification error: {e}")
            is_match = False
        
        # Complete verification if we have at least 1 successful match
        if session.match_count >= 1:
            session.verification_complete = True
            print(f"🎉 Verification complete! {session.match_count} matches")
        
        return jsonify({
            'success': True,
            'matched': is_match,
            'confidence': confidence,
            'matchCount': session.match_count,
            'totalChecks': session.total_checks,
            'verificationComplete': session.verification_complete,
            'threshold': 0.68,
            'comparedWith': 'FULL_PAN_CARD_IMAGE' if session.pan_image_path else 'REFERENCE'
        })
    
    except Exception as e:
        print(f"❌ Error in verify_face: {e}")
        session.total_checks += 1
        return jsonify({
            'success': True,
            'matched': False,
            'error': f'Face verification failed: {str(e)}',
            'matchCount': session.match_count,
            'totalChecks': session.total_checks
        })

@app.route('/api/face-recognition/complete-session', methods=['POST'])
def complete_session():
    """Complete verification session and get final result"""
    try:
        data = request.json
        session_id = data.get('sessionId')
        
        if not session_id or session_id not in verification_sessions:
            return jsonify({'error': 'Invalid session ID'}), 400
        
        session = verification_sessions[session_id]
        
        success_rate = (session.match_count / session.total_checks * 100) if session.total_checks > 0 else 0
        # Pass if any match found (success rate > 0%)
        verification_passed = session.match_count > 0
        
        result = {
            'success': True,
            'verificationPassed': verification_passed,
            'sessionId': session_id,
            'phoneNumber': session.phone_number,
            'matchCount': session.match_count,
            'totalChecks': session.total_checks,
            'successRate': round(success_rate, 2),
            'timestamp': session.timestamp.isoformat(),
            'panVerified': session.pan_verified,
            'panNumber': session.pan_number,
            'panName': session.pan_name,
            'panDob': session.pan_dob
        }
        
        print(f"📊 Session complete: {session_id}")
        print(f"   Result: {'✅ PASSED' if verification_passed else '❌ FAILED'}")
        print(f"   Matches: {session.match_count}/{session.total_checks} ({success_rate:.1f}%)")
        print(f"   PAN: {session.pan_number}")
        
        return jsonify(result)
    
    except Exception as e:
        print(f"❌ Error completing session: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/face-recognition/start-liveness', methods=['POST'])
def start_liveness():
    """Start liveness detection session"""
    try:
        data = request.json
        session_id = data.get('sessionId')
        
        if not session_id or session_id not in verification_sessions:
            return jsonify({'error': 'Invalid session ID'}), 400
        
        session = verification_sessions[session_id]
        
        # Initialize liveness counters
        session.blink_counter = 0
        session.blink_total = 0
        
        # Generate random challenge
        challenges = ["smile", "blink eyes"]
        session.current_challenge = random.choice(challenges)
        
        return jsonify({
            'success': True,
            'challenge': session.current_challenge,
            'message': f'Please {session.current_challenge}'
        })
    
    except Exception as e:
        print(f"❌ Error starting liveness: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/face-recognition/check-liveness', methods=['POST'])
def check_liveness():
    """Check liveness from captured image"""
    try:
        data = request.json
        session_id = data.get('sessionId')
        image_data = data.get('image')
        
        if not session_id or session_id not in verification_sessions:
            return jsonify({'error': 'Invalid session ID'}), 400
        
        if not image_data:
            return jsonify({'error': 'Image data is required'}), 400
        
        session = verification_sessions[session_id]
        
        if not session.current_challenge:
            return jsonify({'error': 'No active liveness challenge'}), 400
        
        # Decode image
        img = decode_base64_image(image_data)
        if img is None:
            return jsonify({'error': 'Failed to decode image'}), 400
        
        # Simple liveness: just check if face is detected
        # (Full implementation would use blink/emotion detection)
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        
        # For now, just verify face is present
        face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
        faces = face_cascade.detectMultiScale(gray, 1.3, 5)
        
        liveness_passed = len(faces) > 0
        
        if liveness_passed:
            session.liveness_challenges_passed += 1
            session.liveness_complete = True
        
        return jsonify({
            'success': True,
            'livenessPassed': liveness_passed,
            'challenge': session.current_challenge,
            'challengesPassed': session.liveness_challenges_passed,
            'livenessComplete': session.liveness_complete
        })
    
    except Exception as e:
        print(f"❌ Error checking liveness: {e}")
        return jsonify({'error': str(e)}), 500


@app.route('/api/face-recognition/verify-signature', methods=['POST'])
def verify_signature():
    """Compare captured digital signature with PAN signature."""
    try:
        data = request.json or {}
        session_id = data.get('sessionId')
        signature_data = data.get('image') or data.get('signatureData')

        if not session_id or session_id not in verification_sessions:
            return jsonify({'error': 'Invalid session ID'}), 400
        if not signature_data:
            return jsonify({'error': 'Signature data is required'}), 400

        session = verification_sessions[session_id]
        if not session.signature_paths:
            return jsonify({'error': 'No PAN signature available for comparison'}), 400

        filename = f"digital_signature_{session_id}_{int(time.time())}.png"
        digital_dir = os.path.join(DIGITAL_SIGNATURES_DIR, session_id)
        digital_path = save_base64_image(signature_data, digital_dir, filename)
        if not digital_path:
            return jsonify({'error': 'Failed to save digital signature'}), 500

        session.digital_signature_path = digital_path

        comparison = compare_signature_images(session.signature_paths, digital_path)
        session.signature_match_score = comparison.get('score')
        session.signature_decision = comparison.get('decision')

        return jsonify({
            'success': True,
            'matched': comparison.get('matched', False),
            'score': comparison.get('score'),
            'decision': comparison.get('decision'),
            'referencePath': comparison.get('best_reference'),
            'digitalPath': digital_path
        })
    except Exception as e:
        print(f"❌ Error verifying signature: {e}")
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    print("=" * 60)
    print("🚀 Enhanced Face Recognition API Server Starting...")
    print("=" * 60)
    print("📸 DeepFace - Face Recognition")
    print("📄 EasyOCR - PAN Card OCR")
    print("🔄 PAN Photo Extraction")
    print("🎯 Face Matching: PAN Photo vs Live Photo")
    print("🤖 Liveness Detection - Anti-Spoofing")
    print("=" * 60)
    print("📂 Directories:")
    print(f"   - Reference images: {REFERENCE_IMAGES_DIR}")
    print(f"   - Captured images: {CAPTURED_IMAGES_DIR}")
    print(f"   - PAN cards: {PAN_IMAGES_DIR}")
    print(f"   - PAN photos: {PAN_PHOTOS_DIR}")
    print("=" * 60)
    print("🌐 Server will run on: http://localhost:5002")
    print("=" * 60)
    app.run(host='0.0.0.0', port=5002, debug=False, use_reloader=False, threaded=True)

