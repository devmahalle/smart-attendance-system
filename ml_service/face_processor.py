import cv2
import numpy as np
import tensorflow as tf
from mtcnn import MTCNN
import pickle
import os
from datetime import datetime
from typing import List, Dict, Optional, Tuple, Any
import logging
from sklearn.metrics.pairwise import cosine_similarity
from deepface import DeepFace

from utils import (
    ImageUtils, FileUtils, ValidationUtils, MathUtils, 
    LoggingUtils, DEFAULT_CONFIDENCE_THRESHOLD
)

# Set up logging
logger = LoggingUtils.setup_logger(__name__, 'logs/face_processor.log')

class FaceProcessor:
    """
    Enhanced face processing class with working MTCNN initialization
    """
    
    def __init__(self):
        """Initialize the face processor with correct MTCNN parameters"""
        try:
            # Initialize MTCNN with correct parameters (no min_face_size parameter)
            self.detector = MTCNN()
            logger.info("✅ MTCNN detector initialized successfully")
        except Exception as mtcnn_error:
            logger.error(f"❌ MTCNN initialization failed: {mtcnn_error}")
            self.detector = None
        
        self.known_face_encodings = []
        self.known_face_names = []
        self.known_student_ids = []
        self.model_name = 'Facenet512'
        
        # File paths
        self.data_dir = 'data'
        self.encodings_file = os.path.join(self.data_dir, 'face_encodings.pkl')
        self.metadata_file = os.path.join(self.data_dir, 'student_metadata.json')
        
        # Ensure data directory exists
        FileUtils.ensure_directory_exists(self.data_dir)
        
        # Load existing data
        self.load_student_database()
        
        logger.info(f"FaceProcessor initialized with {len(self.known_face_encodings)} registered students")
    
    def load_student_database(self) -> bool:
        """Load registered students' face encodings and metadata"""
        try:
            if os.path.exists(self.encodings_file):
                with open(self.encodings_file, 'rb') as f:
                    data = pickle.load(f)
                    self.known_face_encodings = data.get('encodings', [])
                    self.known_face_names = data.get('names', [])
                    self.known_student_ids = data.get('student_ids', [])
                
                logger.info(f"Loaded {len(self.known_face_encodings)} face encodings")
            
            return True
            
        except Exception as e:
            logger.error(f"Error loading student database: {str(e)}")
            return False
    
    def save_student_database(self) -> bool:
        """Save face encodings and metadata to files"""
        try:
            encodings_data = {
                'encodings': self.known_face_encodings,
                'names': self.known_face_names,
                'student_ids': self.known_student_ids,
                'saved_at': datetime.now().isoformat(),
                'model_name': self.model_name,
                'total_students': len(self.known_face_encodings)
            }
            
            with open(self.encodings_file, 'wb') as f:
                pickle.dump(encodings_data, f)
            
            # Save metadata
            metadata = {
                'total_students': len(self.known_face_encodings),
                'last_updated': datetime.now().isoformat(),
                'model_version': self.model_name,
                'students': [
                    {
                        'student_id': sid,
                        'name': name,
                        'registered_at': datetime.now().isoformat()
                    }
                    for sid, name in zip(self.known_student_ids, self.known_face_names)
                ]
            }
            
            FileUtils.save_json(metadata, self.metadata_file)
            
            logger.info(f"Saved database with {len(self.known_face_encodings)} students")
            return True
            
        except Exception as e:
            logger.error(f"Error saving student database: {str(e)}")
            return False
    
    def detect_is_group_photo(self, image: np.ndarray) -> bool:
        """
        Detect if image is likely a group photo
        """
        try:
            height, width = image.shape[:2]
            aspect_ratio = width / height
            
            # Quick face detection using OpenCV (faster than MTCNN)
            gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
            face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
            quick_faces = face_cascade.detectMultiScale(gray, 1.3, 5, minSize=(30, 30))
            
            face_count = len(quick_faces)
            image_area = width * height
            
            # Group photo indicators
            is_wide = aspect_ratio > 1.5
            multiple_faces = face_count > 1
            large_image = image_area > 300000
            
            is_group = is_wide or multiple_faces or (large_image and face_count > 0)
            
            logger.info(f"Image analysis: {width}x{height}, faces: {face_count}, is_group: {is_group}")
            
            return is_group
            
        except Exception as e:
            logger.error(f"Error detecting group photo: {str(e)}")
            return False
    
    @LoggingUtils.log_performance
    def detect_faces(self, image: np.ndarray, is_group_photo: bool = None) -> List[Dict[str, Any]]:
        """
        Enhanced face detection with multiple methods
        """
        try:
            # Auto-detect if not specified
            if is_group_photo is None:
                is_group_photo = self.detect_is_group_photo(image)
            
            # Enhanced preprocessing
            enhanced_image = ImageUtils.enhance_image_quality(image, is_group_photo)
            
            faces = []
            
            # Method 1: MTCNN (if available)
            if self.detector is not None:
                try:
                    # Convert RGB to RGB (MTCNN expects RGB)
                    rgb_image = enhanced_image if len(enhanced_image.shape) == 3 else cv2.cvtColor(enhanced_image, cv2.COLOR_BGR2RGB)
                    
                    # Detect faces with MTCNN
                    detections = self.detector.detect_faces(rgb_image)
                    
                    # Set adaptive confidence threshold
                    confidence_threshold = 0.85 if is_group_photo else 0.90
                    min_face_size = 40 if is_group_photo else 50
                    
                    for detection in detections:
                        confidence = detection['confidence']
                        
                        if confidence > confidence_threshold:
                            x, y, w, h = detection['box']
                            
                            # Ensure coordinates are within image bounds
                            height, width = rgb_image.shape[:2]
                            x = max(0, x)
                            y = max(0, y)
                            w = min(w, width - x)
                            h = min(h, height - y)
                            
                            # Apply size filters
                            if w > min_face_size and h > min_face_size:
                                face_img = rgb_image[y:y+h, x:x+w]
                                
                                # Calculate quality
                                quality_score = self._calculate_face_quality(face_img, is_group_photo)
                                min_quality = 0.3 if is_group_photo else 0.4
                                
                                if quality_score > min_quality:
                                    faces.append({
                                        'face': face_img,
                                        'box': (x, y, w, h),
                                        'confidence': confidence,
                                        'quality': quality_score,
                                        'landmarks': detection.get('keypoints', {}),
                                        'size': (w, h),
                                        'method': 'MTCNN'
                                    })
                    
                    logger.info(f"MTCNN detected {len(faces)} faces")
                    
                except Exception as mtcnn_error:
                    logger.error(f"MTCNN detection failed: {mtcnn_error}")
            
            # Method 2: OpenCV Haar Cascades (backup/additional)
            try:
                additional_faces = self._detect_with_opencv(enhanced_image, faces, is_group_photo)
                faces.extend(additional_faces)
                logger.info(f"OpenCV added {len(additional_faces)} additional faces")
                
            except Exception as opencv_error:
                logger.error(f"OpenCV detection failed: {opencv_error}")
            
            # Sort faces by combined score
            faces.sort(key=lambda x: x['confidence'] * x['quality'], reverse=True)
            
            # Limit faces in group photos
            if is_group_photo and len(faces) > 8:
                faces = faces[:8]
                logger.info(f"Limited group photo to top 8 faces")
            
            logger.info(f"Total detected {len(faces)} faces in {'group' if is_group_photo else 'single'} photo")
            return faces
            
        except Exception as e:
            logger.error(f"Error detecting faces: {str(e)}")
            return []
    
    def _detect_with_opencv(self, image: np.ndarray, existing_faces: List[Dict], is_group_photo: bool) -> List[Dict]:
        """
        OpenCV face detection as backup method
        """
        try:
            additional_faces = []
            
            # Convert to grayscale
            if len(image.shape) == 3:
                gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
            else:
                gray = image
            
            # Load cascade classifier
            face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
            
            # Different parameters for group vs single photos
            if is_group_photo:
                scale_factors = [1.1, 1.2]
                min_neighbors = [3, 4]
                min_size = (30, 30)
            else:
                scale_factors = [1.1]
                min_neighbors = [5]
                min_size = (40, 40)
            
            for scale_factor in scale_factors:
                for min_neighbor in min_neighbors:
                    opencv_faces = face_cascade.detectMultiScale(
                        gray,
                        scaleFactor=scale_factor,
                        minNeighbors=min_neighbor,
                        minSize=min_size
                    )
                    
                    for (x, y, w, h) in opencv_faces:
                        # Check if this face overlaps with existing faces
                        is_duplicate = False
                        for existing in existing_faces:
                            ex, ey, ew, eh = existing['box']
                            overlap = self._calculate_overlap((x, y, w, h), (ex, ey, ew, eh))
                            if overlap > 0.3:
                                is_duplicate = True
                                break
                        
                        if not is_duplicate and w > 30 and h > 30:
                            # Convert coordinates for RGB image
                            if len(image.shape) == 3:
                                face_img = image[y:y+h, x:x+w]
                            else:
                                face_img = cv2.cvtColor(gray[y:y+h, x:x+w], cv2.COLOR_GRAY2RGB)
                            
                            quality = self._calculate_face_quality(face_img, is_group_photo)
                            min_quality = 0.25 if is_group_photo else 0.3
                            
                            if quality > min_quality:
                                additional_faces.append({
                                    'face': face_img,
                                    'box': (x, y, w, h),
                                    'confidence': 0.8,  # Default confidence for OpenCV
                                    'quality': quality,
                                    'landmarks': {},
                                    'size': (w, h),
                                    'method': 'OpenCV'
                                })
            
            return additional_faces
            
        except Exception as e:
            logger.error(f"Error in OpenCV detection: {str(e)}")
            return []
    
    def _calculate_overlap(self, box1: Tuple, box2: Tuple) -> float:
        """Calculate overlap between two bounding boxes"""
        try:
            x1, y1, w1, h1 = box1
            x2, y2, w2, h2 = box2
            
            # Calculate intersection
            x_left = max(x1, x2)
            y_top = max(y1, y2)
            x_right = min(x1 + w1, x2 + w2)
            y_bottom = min(y1 + h1, y2 + h2)
            
            if x_right < x_left or y_bottom < y_top:
                return 0.0
            
            intersection = (x_right - x_left) * (y_bottom - y_top)
            area1 = w1 * h1
            area2 = w2 * h2
            union = area1 + area2 - intersection
            
            return intersection / union if union > 0 else 0.0
            
        except Exception:
            return 0.0
    
    def _calculate_face_quality(self, face_img: np.ndarray, is_group_context: bool = False) -> float:
        """
        Calculate face quality score
        """
        try:
            # Convert to grayscale if needed
            if len(face_img.shape) == 3:
                gray = cv2.cvtColor(face_img, cv2.COLOR_RGB2GRAY)
            else:
                gray = face_img
            
            # Sharpness using Laplacian variance
            laplacian_var = cv2.Laplacian(gray, cv2.CV_64F).var()
            if is_group_context:
                sharpness_score = min(laplacian_var / 500, 1.0)
            else:
                sharpness_score = min(laplacian_var / 800, 1.0)
            
            # Brightness
            brightness = np.mean(gray) / 255.0
            brightness_score = 1.0 - abs(brightness - 0.5) * 2
            
            # Contrast
            contrast_score = min(gray.std() / 80.0, 1.0)
            
            # Size score
            height, width = face_img.shape[:2]
            if is_group_context:
                size_score = 1.0 if min(width, height) >= 50 else min(width, height) / 50.0
            else:
                size_score = 1.0 if min(width, height) >= 60 else min(width, height) / 60.0
            
            # Combined quality score
            quality = (sharpness_score * 0.4 + brightness_score * 0.3 + 
                      contrast_score * 0.2 + size_score * 0.1)
            
            return min(quality, 1.0)
            
        except Exception as e:
            logger.error(f"Error calculating face quality: {str(e)}")
            return 0.4
    
    @LoggingUtils.log_performance
    def get_face_embedding(self, face_img: np.ndarray) -> Optional[np.ndarray]:
        """
        Generate face embedding using DeepFace
        """
        try:
            # Ensure correct format for DeepFace
            if len(face_img.shape) == 3 and face_img.shape[2] == 3:
                # Convert RGB to BGR for DeepFace
                face_bgr = cv2.cvtColor(face_img, cv2.COLOR_RGB2BGR)
            else:
                face_bgr = face_img
            
            # Resize to optimal size
            face_resized = cv2.resize(face_bgr, (160, 160), interpolation=cv2.INTER_CUBIC)
            
            # Apply slight smoothing
            face_smooth = cv2.GaussianBlur(face_resized, (3, 3), 0.5)
            
            # Get embedding using DeepFace
            embedding = DeepFace.represent(
                img_path=face_smooth,
                model_name=self.model_name,
                enforce_detection=False,
                detector_backend='skip'
            )
            
            if embedding and len(embedding) > 0:
                embed_vector = np.array(embedding[0]['embedding'])
                # Normalize the embedding
                norm = np.linalg.norm(embed_vector)
                if norm > 0:
                    embed_vector = embed_vector / norm
                return embed_vector
            
            return None
            
        except Exception as e:
            logger.error(f"Error generating face embedding: {str(e)}")
            return None
    
    @LoggingUtils.log_performance
    def recognize_face(self, face_embedding: np.ndarray, threshold: float = DEFAULT_CONFIDENCE_THRESHOLD, is_group_context: bool = False) -> Tuple[Optional[Dict[str, Any]], float]:
        """
        Enhanced face recognition with context awareness
        """
        if len(self.known_face_encodings) == 0:
            return None, 1.0
        
        try:
            # Calculate similarities
            similarities = []
            distances = []
            
            for known_encoding in self.known_face_encodings:
                # Cosine similarity
                similarity = MathUtils.calculate_cosine_similarity(face_embedding, known_encoding)
                similarities.append(similarity)
                
                # Euclidean distance
                distance = MathUtils.calculate_euclidean_distance(face_embedding, known_encoding)
                distances.append(distance)
            
            # Find best matches
            max_similarity_idx = np.argmax(similarities)
            min_distance_idx = np.argmin(distances)
            
            max_similarity = similarities[max_similarity_idx]
            min_distance = distances[min_distance_idx]
            
            # Context-aware thresholds
            if is_group_context:
                similarity_threshold = max(threshold * 0.85, 0.5)  # More lenient for group photos
                distance_threshold = 0.7
            else:
                similarity_threshold = max(threshold, 0.6)
                distance_threshold = 0.5
            
            # Check if both metrics agree and meet thresholds
            metrics_agree = max_similarity_idx == min_distance_idx
            similarity_pass = max_similarity >= similarity_threshold
            distance_pass = min_distance <= distance_threshold
            
            if similarity_pass and distance_pass and metrics_agree:
                # Calculate combined confidence
                confidence = (max_similarity * 0.7) + ((1 - min_distance) * 0.3)
                confidence = min(confidence, 1.0)
                
                student_info = {
                    'student_id': self.known_student_ids[max_similarity_idx],
                    'name': self.known_face_names[max_similarity_idx],
                    'confidence': float(confidence),
                    'similarity_score': float(max_similarity),
                    'distance_score': float(min_distance)
                }
                
                return student_info, min_distance
            
            return None, min_distance
            
        except Exception as e:
            logger.error(f"Error recognizing face: {str(e)}")
            return None, 1.0
    
    @LoggingUtils.log_performance
    def process_image(self, image_data: str, confidence_threshold: float = DEFAULT_CONFIDENCE_THRESHOLD) -> Dict[str, Any]:
        """
        Process image for face recognition with enhanced error handling
        """
        try:
            # Validate input
            if not ValidationUtils.validate_image_data(image_data):
                return {
                    'success': False,
                    'error': 'Invalid image data',
                    'recognized_students': [],
                    'faces_detected': 0
                }
            
            # Decode image
            image = ImageUtils.decode_base64_to_image(image_data)
            if image is None:
                return {
                    'success': False,
                    'error': 'Failed to decode image',
                    'recognized_students': [],
                    'faces_detected': 0
                }
            
            # Resize image if too large
            image = ImageUtils.resize_image(image, max_size=1200)
            
            # Detect if group photo
            is_group_photo = self.detect_is_group_photo(image)
            logger.info(f"Processing {'group' if is_group_photo else 'single'} photo")
            
            # Detect faces
            detected_faces = self.detect_faces(image, is_group_photo)
            
            if not detected_faces:
                logger.info("No faces detected in image")
                return {
                    'success': True,
                    'recognized_students': [],
                    'faces_detected': 0,
                    'unregistered_faces': 0,
                    'photo_type': 'group' if is_group_photo else 'single',
                    'processing_timestamp': datetime.now().isoformat()
                }
            
            # Process each detected face
            recognized_students = []
            unregistered_faces = 0
            
            for i, face_data in enumerate(detected_faces):
                try:
                    # Get face embedding
                    embedding = self.get_face_embedding(face_data['face'])
                    
                    if embedding is not None:
                        # Recognize face
                        student_info, distance = self.recognize_face(
                            embedding, 
                            confidence_threshold, 
                            is_group_photo
                        )
                        
                        if student_info:
                            # Check for duplicates
                            existing_student = None
                            for existing in recognized_students:
                                if existing['student_id'] == student_info['student_id']:
                                    existing_student = existing
                                    break
                            
                            # Only add if not duplicate or significantly better
                            should_add = True
                            if existing_student:
                                confidence_diff = student_info['confidence'] - existing_student['confidence']
                                if confidence_diff < 0.1:
                                    should_add = False
                                else:
                                    recognized_students.remove(existing_student)
                            
                            if should_add:
                                student_info.update({
                                    'detection_box': face_data['box'],
                                    'face_quality': face_data['quality'],
                                    'face_size': face_data['size'],
                                    'detection_method': face_data.get('method', 'unknown')
                                })
                                recognized_students.append(student_info)
                        else:
                            unregistered_faces += 1
                    else:
                        unregistered_faces += 1
                        
                except Exception as face_error:
                    logger.error(f"Error processing face {i}: {str(face_error)}")
                    unregistered_faces += 1
            
            logger.info(f"Recognition complete: {len(recognized_students)} students recognized, "
                       f"{unregistered_faces} unregistered faces")
            
            return {
                'success': True,
                'recognized_students': recognized_students,
                'faces_detected': len(detected_faces),
                'unregistered_faces': unregistered_faces,
                'photo_type': 'group' if is_group_photo else 'single',
                'confidence_threshold': confidence_threshold,
                'processing_timestamp': datetime.now().isoformat()
            }
            
        except Exception as e:
            logger.error(f"Error processing image: {str(e)}")
            return {
                'success': False,
                'error': str(e),
                'recognized_students': [],
                'faces_detected': 0
            }
    
    def register_student(self, student_id: str, name: str, face_images: List[str]) -> bool:
        """
        Register new student with face images
        """
        try:
            # Validate inputs
            if not ValidationUtils.validate_student_id(student_id):
                logger.error(f"Invalid student ID: {student_id}")
                return False
            
            if not name or not isinstance(name, str):
                logger.error(f"Invalid student name: {name}")
                return False
            
            if not face_images or len(face_images) < 2:
                logger.error("At least 2 face images required for registration")
                return False
            
            student_id = student_id.strip().upper()
            name = name.strip()
            
            # Process face images
            valid_embeddings = []
            quality_scores = []
            
            for i, img_data in enumerate(face_images):
                if not ValidationUtils.validate_image_data(img_data):
                    logger.warning(f"Invalid image data for image {i+1}")
                    continue
                
                # Decode image
                image = ImageUtils.decode_base64_to_image(img_data)
                if image is None:
                    logger.warning(f"Failed to decode image {i+1}")
                    continue
                
                # Detect faces (use single photo mode)
                faces = self.detect_faces(image, is_group_photo=False)
                
                if faces:
                    # Use the best quality face
                    best_face = max(faces, key=lambda x: x['quality'] * x['confidence'])
                    
                    if best_face['quality'] < 0.3:
                        logger.warning(f"Image {i+1} quality too low: {best_face['quality']:.2f}")
                        continue
                    
                    # Get embedding
                    embedding = self.get_face_embedding(best_face['face'])
                    
                    if embedding is not None:
                        valid_embeddings.append(embedding)
                        quality_scores.append(best_face['quality'])
                        logger.info(f"Processed registration image {i+1} for student {student_id}")
                else:
                    logger.warning(f"No faces found in registration image {i+1}")
            
            if len(valid_embeddings) < 2:
                logger.error(f"Only {len(valid_embeddings)} valid face samples found, need at least 2")
                return False
            
            # Calculate quality-weighted average embedding
            if sum(quality_scores) > 0:
                total_weight = sum(quality_scores)
                weighted_embeddings = [
                    embedding * (quality / total_weight) 
                    for embedding, quality in zip(valid_embeddings, quality_scores)
                ]
                avg_embedding = np.sum(weighted_embeddings, axis=0)
            else:
                avg_embedding = np.mean(valid_embeddings, axis=0)
            
            # Normalize embedding
            avg_embedding = MathUtils.normalize_vector(avg_embedding)
            
            # Check if student already exists
            if student_id in self.known_student_ids:
                # Update existing student
                idx = self.known_student_ids.index(student_id)
                self.known_face_encodings[idx] = avg_embedding
                self.known_face_names[idx] = name
                logger.info(f"Updated existing student: {student_id}")
            else:
                # Add new student
                self.known_face_encodings.append(avg_embedding)
                self.known_face_names.append(name)
                self.known_student_ids.append(student_id)
                logger.info(f"Registered new student: {student_id}")
            
            # Save to database
            success = self.save_student_database()
            
            if success:
                logger.info(f"Successfully registered student {student_id} - {name} "
                           f"with {len(valid_embeddings)} face samples")
            
            return success
            
        except Exception as e:
            logger.error(f"Error registering student {student_id}: {str(e)}")
            return False
    
    def get_registered_students(self) -> List[Dict[str, str]]:
        """Get list of all registered students"""
        try:
            return [
                {
                    'student_id': student_id,
                    'name': name
                }
                for student_id, name in zip(self.known_student_ids, self.known_face_names)
            ]
        except Exception as e:
            logger.error(f"Error getting registered students: {str(e)}")
            return []
    
    def delete_student(self, student_id: str) -> bool:
        """Delete a registered student"""
        try:
            student_id = student_id.strip().upper()
            
            if student_id in self.known_student_ids:
                idx = self.known_student_ids.index(student_id)
                
                # Remove from all lists
                self.known_student_ids.pop(idx)
                self.known_face_names.pop(idx)
                self.known_face_encodings.pop(idx)
                
                # Save updated database
                success = self.save_student_database()
                
                if success:
                    logger.info(f"Deleted student: {student_id}")
                
                return success
            else:
                logger.warning(f"Student not found: {student_id}")
                return False
                
        except Exception as e:
            logger.error(f"Error deleting student {student_id}: {str(e)}")
            return False
    
    def get_system_stats(self) -> Dict[str, Any]:
        """Get system statistics"""
        try:
            return {
                'total_registered_students': len(self.known_face_encodings),
                'model_name': self.model_name,
                'last_updated': datetime.now().isoformat(),
                'database_file_exists': os.path.exists(self.encodings_file),
                'metadata_file_exists': os.path.exists(self.metadata_file),
                'mtcnn_available': self.detector is not None,
                'detection_methods': ['MTCNN', 'OpenCV'] if self.detector else ['OpenCV'],
                'optimized_for': 'single_and_group_photos'
            }
        except Exception as e:
            logger.error(f"Error getting system stats: {str(e)}")
            return {}
