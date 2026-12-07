#cammands
# 2 = python face_recognition_service.py
# venv\Scripts\activate
 # 1 = venv\Scripts\Activate.ps1
 
 #py -m venv venv
#.\venv\Scripts\Activate.ps1

import cv2
import numpy as np
import base64
import os
import json
import logging
from datetime import datetime
from typing import List, Tuple, Optional, Dict, Any
from PIL import Image
import io

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class ImageUtils:
    """Enhanced utility class for image processing operations"""
    
    @staticmethod
    def decode_base64_to_image(base64_str: str) -> Optional[np.ndarray]:
        """
        Decode base64 string to OpenCV image with enhanced error handling
        
        Args:
            base64_str: Base64 encoded image string
            
        Returns:
            OpenCV image array (RGB format) or None if failed
        """
        try:
            # Remove data URL prefix if present
            if ',' in base64_str:
                base64_str = base64_str.split(',')[1]
            
            # Decode base64
            img_data = base64.b64decode(base64_str)
            
            # Method 1: Try with PIL first (better format support)
            try:
                pil_image = Image.open(io.BytesIO(img_data))
                if pil_image.mode != 'RGB':
                    pil_image = pil_image.convert('RGB')
                # Convert PIL to numpy array (RGB format)
                img_array = np.array(pil_image)
                logger.debug(f"Decoded image using PIL: {img_array.shape}")
                return img_array
            except Exception as pil_error:
                logger.debug(f"PIL decode failed: {pil_error}")
            
            # Method 2: Fallback to OpenCV
            np_arr = np.frombuffer(img_data, np.uint8)
            img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            
            if img is None:
                logger.error("Failed to decode image from base64")
                return None
            
            # Convert BGR to RGB for consistency
            img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
            logger.debug(f"Decoded image using OpenCV: {img_rgb.shape}")
            return img_rgb
            
        except Exception as e:
            logger.error(f"Error decoding base64 image: {str(e)}")
            return None
    
    @staticmethod
    def encode_image_to_base64(img: np.ndarray, format: str = '.jpg') -> str:
        """
        Encode image to base64 string with enhanced quality
        
        Args:
            img: Image array (RGB or BGR)
            format: Image format (default: .jpg)
            
        Returns:
            Base64 encoded image string
        """
        try:
            # Convert RGB to BGR if needed for OpenCV
            if len(img.shape) == 3 and img.shape[2] == 3:
                # Assume RGB, convert to BGR for OpenCV
                img_bgr = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
            else:
                img_bgr = img
            
            # Set encoding parameters for better quality
            if format.lower() in ['.jpg', '.jpeg']:
                encode_params = [cv2.IMWRITE_JPEG_QUALITY, 95]
            elif format.lower() == '.png':
                encode_params = [cv2.IMWRITE_PNG_COMPRESSION, 1]
            else:
                encode_params = []
            
            _, buffer = cv2.imencode(format, img_bgr, encode_params)
            img_base64 = base64.b64encode(buffer).decode('utf-8')
            return f"data:image/jpeg;base64,{img_base64}"
            
        except Exception as e:
            logger.error(f"Error encoding image to base64: {str(e)}")
            return ""
    
    @staticmethod
    def resize_image(img: np.ndarray, max_size: int = 1200) -> np.ndarray:
        """
        Resize image while maintaining aspect ratio with optimized settings
        
        Args:
            img: Input image
            max_size: Maximum dimension (width or height)
            
        Returns:
            Resized image
        """
        try:
            height, width = img.shape[:2]
            
            if max(width, height) <= max_size:
                return img
            
            # Calculate scaling factor
            if width > height:
                new_width = max_size
                new_height = int(height * (max_size / width))
            else:
                new_height = max_size
                new_width = int(width * (max_size / height))
            
            # Use high-quality interpolation
            resized = cv2.resize(img, (new_width, new_height), interpolation=cv2.INTER_AREA)
            logger.debug(f"Resized image from {width}x{height} to {new_width}x{new_height}")
            
            return resized
            
        except Exception as e:
            logger.error(f"Error resizing image: {str(e)}")
            return img
    
    @staticmethod
    def enhance_image_quality(img: np.ndarray, is_group_photo: bool = False) -> np.ndarray:
        """
        Enhanced image quality improvement with context awareness
        
        Args:
            img: Input image (RGB format)
            is_group_photo: Whether this is a group photo (different enhancement strategy)
            
        Returns:
            Enhanced image
        """
        try:
            # Convert RGB to BGR for OpenCV processing
            if len(img.shape) == 3 and img.shape[2] == 3:
                img_bgr = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
            else:
                img_bgr = img
            
            # Convert to LAB color space for better enhancement
            lab = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2LAB)
            l, a, b = cv2.split(lab)
            
            # Apply CLAHE with different settings based on photo type
            if is_group_photo:
                # More aggressive enhancement for group photos
                clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(10, 10))
            else:
                # Standard enhancement for single photos
                clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            
            l = clahe.apply(l)
            
            # Merge channels and convert back to BGR
            enhanced = cv2.merge([l, a, b])
            enhanced_bgr = cv2.cvtColor(enhanced, cv2.COLOR_LAB2BGR)
            
            # Apply noise reduction
            if is_group_photo:
                # Slight denoising for group photos
                enhanced_bgr = cv2.bilateralFilter(enhanced_bgr, 5, 80, 80)
            else:
                # Minimal processing for single photos
                enhanced_bgr = cv2.GaussianBlur(enhanced_bgr, (3, 3), 0.5)
            
            # Convert back to RGB
            enhanced_rgb = cv2.cvtColor(enhanced_bgr, cv2.COLOR_BGR2RGB)
            
            logger.debug(f"Enhanced image quality ({'group' if is_group_photo else 'single'} photo)")
            return enhanced_rgb
            
        except Exception as e:
            logger.error(f"Error enhancing image: {str(e)}")
            return img
    
    @staticmethod
    def preprocess_for_face_detection(img: np.ndarray, is_group_photo: bool = False) -> np.ndarray:
        """
        Specialized preprocessing for face detection
        
        Args:
            img: Input image (RGB format)
            is_group_photo: Whether this is a group photo
            
        Returns:
            Preprocessed image
        """
        try:
            # Enhanced preprocessing for group photos
            if is_group_photo:
                # Convert to BGR for OpenCV
                img_bgr = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
                
                # Histogram equalization
                yuv = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2YUV)
                yuv[:,:,0] = cv2.equalizeHist(yuv[:,:,0])
                img_bgr = cv2.cvtColor(yuv, cv2.COLOR_YUV2BGR)
                
                # Sharpening kernel
                kernel = np.array([[-1,-1,-1], [-1,9,-1], [-1,-1,-1]])
                sharpened = cv2.filter2D(img_bgr, -1, kernel)
                
                # Blend original and sharpened
                result_bgr = cv2.addWeighted(img_bgr, 0.6, sharpened, 0.4, 0)
                
                # Convert back to RGB
                result_rgb = cv2.cvtColor(result_bgr, cv2.COLOR_BGR2RGB)
                return result_rgb
            else:
                # Standard enhancement for single photos
                return ImageUtils.enhance_image_quality(img, False)
                
        except Exception as e:
            logger.error(f"Error in face detection preprocessing: {str(e)}")
            return img
    
    @staticmethod
    def calculate_image_quality_score(img: np.ndarray) -> float:
        """
        Calculate overall image quality score
        
        Args:
            img: Input image
            
        Returns:
            Quality score (0-1, higher is better)
        """
        try:
            # Convert to grayscale
            if len(img.shape) == 3:
                gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
            else:
                gray = img
            
            # Calculate sharpness using Laplacian variance
            laplacian_var = cv2.Laplacian(gray, cv2.CV_64F).var()
            sharpness_score = min(laplacian_var / 1000, 1.0)
            
            # Calculate brightness score
            brightness = np.mean(gray) / 255.0
            brightness_score = 1.0 - abs(brightness - 0.5) * 2
            
            # Calculate contrast score
            contrast_score = min(gray.std() / 128.0, 1.0)
            
            # Combined quality score
            quality = (sharpness_score * 0.5 + brightness_score * 0.3 + contrast_score * 0.2)
            
            return min(max(quality, 0.0), 1.0)
            
        except Exception as e:
            logger.error(f"Error calculating image quality: {str(e)}")
            return 0.5


class FileUtils:
    """Enhanced utility class for file operations"""
    
    @staticmethod
    def ensure_directory_exists(directory_path: str) -> bool:
        """
        Ensure directory exists, create if it doesn't
        
        Args:
            directory_path: Path to directory
            
        Returns:
            True if directory exists or was created successfully
        """
        try:
            if not directory_path:
                return False
            
            os.makedirs(directory_path, exist_ok=True)
            return True
        except Exception as e:
            logger.error(f"Error creating directory {directory_path}: {str(e)}")
            return False
    
    @staticmethod
    def save_json(data: Dict[str, Any], filepath: str) -> bool:
        """
        Save data as JSON file with enhanced error handling
        
        Args:
            data: Data to save
            filepath: File path
            
        Returns:
            True if saved successfully
        """
        try:
            # Ensure directory exists
            directory = os.path.dirname(filepath)
            if directory and not FileUtils.ensure_directory_exists(directory):
                return False
            
            # Custom JSON encoder for numpy arrays and other types
            def json_serializer(obj):
                if isinstance(obj, np.ndarray):
                    return obj.tolist()
                elif isinstance(obj, np.integer):
                    return int(obj)
                elif isinstance(obj, np.floating):
                    return float(obj)
                elif isinstance(obj, datetime):
                    return obj.isoformat()
                return str(obj)
            
            with open(filepath, 'w', encoding='utf-8') as f:
                json.dump(data, f, indent=2, default=json_serializer, ensure_ascii=False)
            
            logger.debug(f"Successfully saved JSON to {filepath}")
            return True
            
        except Exception as e:
            logger.error(f"Error saving JSON to {filepath}: {str(e)}")
            return False
    
    @staticmethod
    def load_json(filepath: str) -> Optional[Dict[str, Any]]:
        """
        Load data from JSON file with enhanced error handling
        
        Args:
            filepath: File path
            
        Returns:
            Loaded data or None if failed
        """
        try:
            if not os.path.exists(filepath):
                logger.debug(f"JSON file does not exist: {filepath}")
                return None
                
            with open(filepath, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            logger.debug(f"Successfully loaded JSON from {filepath}")
            return data
                
        except Exception as e:
            logger.error(f"Error loading JSON from {filepath}: {str(e)}")
            return None
    
    @staticmethod
    def get_file_size(filepath: str) -> Optional[int]:
        """
        Get file size in bytes
        
        Args:
            filepath: File path
            
        Returns:
            File size in bytes or None if failed
        """
        try:
            if os.path.exists(filepath):
                return os.path.getsize(filepath)
            return None
        except Exception as e:
            logger.error(f"Error getting file size for {filepath}: {str(e)}")
            return None
    
    @staticmethod
    def backup_file(filepath: str, backup_suffix: str = '.backup') -> bool:
        """
        Create a backup of the file
        
        Args:
            filepath: Original file path
            backup_suffix: Suffix for backup file
            
        Returns:
            True if backup was created successfully
        """
        try:
            if not os.path.exists(filepath):
                return False
            
            backup_path = filepath + backup_suffix
            
            import shutil
            shutil.copy2(filepath, backup_path)
            
            logger.debug(f"Created backup: {backup_path}")
            return True
            
        except Exception as e:
            logger.error(f"Error creating backup for {filepath}: {str(e)}")
            return False


class ValidationUtils:
    """Enhanced utility class for data validation"""
    
    @staticmethod
    def validate_student_id(student_id: str) -> bool:
        """
        Validate student ID format with enhanced checks
        
        Args:
            student_id: Student ID to validate
            
        Returns:
            True if valid
        """
        if not student_id or not isinstance(student_id, str):
            return False
        
        # Remove whitespace and convert to uppercase
        student_id = student_id.strip().upper()
        
        # Check length (between 6 and 15 characters)
        if len(student_id) < 6 or len(student_id) > 15:
            return False
        
        # Check for valid characters (alphanumeric with some special chars)
        import re
        if not re.match(r'^[A-Z0-9\-_]+$', student_id):
            return False
        
        return True
    
    @staticmethod
    def validate_image_data(image_data: str) -> bool:
        """
        Validate base64 image data with comprehensive checks
        
        Args:
            image_data: Base64 image string
            
        Returns:
            True if valid
        """
        if not image_data or not isinstance(image_data, str):
            return False
        
        # Check minimum length
        if len(image_data) < 100:
            return False
        
        # Check for data URL format
        if image_data.startswith('data:image/'):
            if ',' not in image_data:
                return False
        
        try:
            # Try to decode the image
            img = ImageUtils.decode_base64_to_image(image_data)
            if img is None:
                return False
            
            # Check image dimensions
            height, width = img.shape[:2]
            if height < 50 or width < 50:
                return False
            
            # Check if image is too large
            if height > 5000 or width > 5000:
                return False
            
            return True
            
        except Exception as e:
            logger.debug(f"Image validation failed: {str(e)}")
            return False
    
    @staticmethod
    def validate_confidence_score(confidence: float) -> bool:
        """
        Validate confidence score with type checking
        
        Args:
            confidence: Confidence score
            
        Returns:
            True if valid (between 0 and 1)
        """
        if not isinstance(confidence, (int, float)):
            return False
        
        return 0 <= confidence <= 1
    
    @staticmethod
    def validate_face_box(box: Tuple[int, int, int, int], img_shape: Tuple[int, int]) -> bool:
        """
        Validate face bounding box coordinates
        
        Args:
            box: Face bounding box (x, y, width, height)
            img_shape: Image shape (height, width)
            
        Returns:
            True if valid
        """
        try:
            x, y, w, h = box
            img_height, img_width = img_shape
            
            # Check if coordinates are within image bounds
            if x < 0 or y < 0 or x + w > img_width or y + h > img_height:
                return False
            
            # Check minimum size
            if w < 20 or h < 20:
                return False
            
            return True
            
        except Exception:
            return False


class MathUtils:
    """Enhanced utility class for mathematical operations"""
    
    @staticmethod
    def calculate_euclidean_distance(vec1: np.ndarray, vec2: np.ndarray) -> float:
        """
        Calculate Euclidean distance between two vectors with error handling
        
        Args:
            vec1: First vector
            vec2: Second vector
            
        Returns:
            Euclidean distance
        """
        try:
            # Ensure vectors are numpy arrays
            vec1 = np.asarray(vec1, dtype=np.float64)
            vec2 = np.asarray(vec2, dtype=np.float64)
            
            # Check if vectors have same shape
            if vec1.shape != vec2.shape:
                logger.warning(f"Vector shapes don't match: {vec1.shape} vs {vec2.shape}")
                return 1.0
            
            distance = np.linalg.norm(vec1 - vec2)
            return float(distance)
            
        except Exception as e:
            logger.error(f"Error calculating Euclidean distance: {str(e)}")
            return 1.0
    
    @staticmethod
    def calculate_cosine_similarity(vec1: np.ndarray, vec2: np.ndarray) -> float:
        """
        Calculate cosine similarity between two vectors with enhanced accuracy
        
        Args:
            vec1: First vector
            vec2: Second vector
            
        Returns:
            Cosine similarity (0 to 1, higher is more similar)
        """
        try:
            # Ensure vectors are numpy arrays
            vec1 = np.asarray(vec1, dtype=np.float64)
            vec2 = np.asarray(vec2, dtype=np.float64)
            
            # Check if vectors have same shape
            if vec1.shape != vec2.shape:
                logger.warning(f"Vector shapes don't match: {vec1.shape} vs {vec2.shape}")
                return 0.0
            
            # Calculate dot product
            dot_product = np.dot(vec1, vec2)
            
            # Calculate norms
            norm1 = np.linalg.norm(vec1)
            norm2 = np.linalg.norm(vec2)
            
            # Handle zero vectors
            if norm1 == 0 or norm2 == 0:
                return 0.0
            
            # Calculate cosine similarity
            similarity = dot_product / (norm1 * norm2)
            
            # Ensure result is in valid range [0, 1]
            # Convert from [-1, 1] to [0, 1] range
            similarity = (similarity + 1) / 2
            similarity = max(0.0, min(1.0, similarity))
            
            return float(similarity)
            
        except Exception as e:
            logger.error(f"Error calculating cosine similarity: {str(e)}")
            return 0.0
    
    @staticmethod
    def normalize_vector(vector: np.ndarray) -> np.ndarray:
        """
        Normalize vector to unit length with error handling
        
        Args:
            vector: Input vector
            
        Returns:
            Normalized vector
        """
        try:
            vector = np.asarray(vector, dtype=np.float64)
            norm = np.linalg.norm(vector)
            
            if norm == 0:
                logger.warning("Cannot normalize zero vector")
                return vector
            
            return vector / norm
            
        except Exception as e:
            logger.error(f"Error normalizing vector: {str(e)}")
            return vector
    
    @staticmethod
    def calculate_overlap_ratio(box1: Tuple[int, int, int, int], box2: Tuple[int, int, int, int]) -> float:
        """
        Calculate overlap ratio between two bounding boxes
        
        Args:
            box1: First bounding box (x, y, width, height)
            box2: Second bounding box (x, y, width, height)
            
        Returns:
            Overlap ratio (0 to 1)
        """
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
            
            # Calculate union
            area1 = w1 * h1
            area2 = w2 * h2
            union = area1 + area2 - intersection
            
            if union == 0:
                return 0.0
            
            return intersection / union
            
        except Exception as e:
            logger.error(f"Error calculating overlap ratio: {str(e)}")
            return 0.0


class LoggingUtils:
    """Enhanced utility class for logging operations"""
    
    @staticmethod
    def setup_logger(name: str, log_file: str = None, level: int = logging.INFO) -> logging.Logger:
        """
        Set up logger with file and console handlers
        
        Args:
            name: Logger name
            log_file: Log file path (optional)
            level: Logging level
            
        Returns:
            Configured logger
        """
        logger = logging.getLogger(name)
        logger.setLevel(level)
        
        # Clear existing handlers to avoid duplicates
        logger.handlers.clear()
        
        # Create formatter
        formatter = logging.Formatter(
            '%(asctime)s - %(name)s - %(levelname)s - %(message)s',
            datefmt='%Y-%m-%d %H:%M:%S'
        )
        
        # Console handler
        console_handler = logging.StreamHandler()
        console_handler.setFormatter(formatter)
        console_handler.setLevel(level)
        logger.addHandler(console_handler)
        
        # File handler (if specified)
        if log_file:
            try:
                FileUtils.ensure_directory_exists(os.path.dirname(log_file))
                file_handler = logging.FileHandler(log_file, encoding='utf-8')
                file_handler.setFormatter(formatter)
                file_handler.setLevel(level)
                logger.addHandler(file_handler)
            except Exception as e:
                logger.warning(f"Could not create file handler for {log_file}: {str(e)}")
        
        return logger
    
    @staticmethod
    def log_performance(func):
        """
        Decorator to log function performance with detailed metrics
        
        Args:
            func: Function to wrap
            
        Returns:
            Wrapped function
        """
        def wrapper(*args, **kwargs):
            start_time = datetime.now()
            func_logger = logging.getLogger(func.__module__)
            
            try:
                result = func(*args, **kwargs)
                end_time = datetime.now()
                execution_time = (end_time - start_time).total_seconds()
                
                func_logger.debug(f"✅ {func.__name__} completed in {execution_time:.4f} seconds")
                return result
                
            except Exception as e:
                end_time = datetime.now()
                execution_time = (end_time - start_time).total_seconds()
                
                func_logger.error(f"❌ {func.__name__} failed after {execution_time:.4f} seconds: {str(e)}")
                raise
        
        return wrapper
    
    @staticmethod
    def log_system_info():
        """Log system information for debugging"""
        import platform
        import psutil
        
        try:
            system_logger = logging.getLogger('system_info')
            system_logger.info(f"System: {platform.system()} {platform.release()}")
            system_logger.info(f"Python: {platform.python_version()}")
            system_logger.info(f"CPU: {psutil.cpu_count()} cores")
            system_logger.info(f"Memory: {psutil.virtual_memory().total / (1024**3):.1f} GB")
        except Exception as e:
            logger.debug(f"Could not log system info: {str(e)}")


# Global constants with enhanced configuration
SUPPORTED_IMAGE_FORMATS = ['.jpg', '.jpeg', '.png', '.bmp', '.tiff', '.webp']
MAX_IMAGE_SIZE = 15 * 1024 * 1024  # 15MB
MIN_IMAGE_DIMENSION = 50
MAX_IMAGE_DIMENSION = 4096
MIN_FACE_SIZE = (40, 40)  # Smaller for group photos
MAX_FACE_SIZE = (600, 600)
DEFAULT_CONFIDENCE_THRESHOLD = 0.6

# Face recognition specific constants
FACE_RECOGNITION_MODELS = ['Facenet', 'Facenet512', 'OpenFace', 'DeepFace', 'ArcFace']
DEFAULT_FACE_MODEL = 'Facenet512'

# Group photo detection thresholds
GROUP_PHOTO_ASPECT_RATIO_THRESHOLD = 1.5
GROUP_PHOTO_FACE_COUNT_THRESHOLD = 2
GROUP_PHOTO_SIZE_THRESHOLD = 300000  # pixels

# Quality thresholds
MIN_FACE_QUALITY_SINGLE = 0.4
MIN_FACE_QUALITY_GROUP = 0.3
MIN_IMAGE_QUALITY = 0.2

# Performance settings
MAX_FACES_PER_IMAGE = 10
FACE_DETECTION_TIMEOUT = 30  # seconds
EMBEDDING_GENERATION_TIMEOUT = 10  # seconds

logger.info("Enhanced utils.py loaded successfully")
