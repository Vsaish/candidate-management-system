const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const mongoose = require('mongoose'); // Import mongoose

const app = express();
const PORT = 3000;

// --- MongoDB Connection Setup ---
const MONGO_URI = 'YOUR_MONGODB_ATLAS_CONNECTION_STRING'; // 👈 PASTE YOUR CONNECTION STRING HERE

mongoose.connect(MONGO_URI)
    .then(() => console.log('Successfully connected to MongoDB Atlas!'))
    .catch(err => console.error('Connection error:', err));


// --- Mongoose Schemas (Based on your document) ---

// 1. Candidates Schema [cite: 6]
const candidateSchema = new mongoose.Schema({
    email: { type: String, required: true, unique: true },
    password_hash: { type: String, required: true },
    created_at: { type: Date, default: Date.now },
    last_login: { type: Date },
    is_active: { type: Boolean, default: true }
});

// 2. Candidate Profiles Schema [cite: 9]
const profileSchema = new mongoose.Schema({
    candidate_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', required: true, unique: true },
    full_name: String,
    phone_number: String,
    dob: Date,
    gender: String,
    location: String,
    education: String,
    experience: String,
    skills: String,
    created_at: { type: Date, default: Date.now }
});

// 3. Resumes Schema [cite: 12]
const resumeSchema = new mongoose.Schema({
    candidate_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', required: true },
    file_name: String,
    file_path: String,
    uploaded_at: { type: Date, default: Date.now },
    file_type: String
});

// --- Mongoose Models ---
const Candidate = mongoose.model('Candidate', candidateSchema);
const CandidateProfile = mongoose.model('CandidateProfile', profileSchema);
const Resume = mongoose.model('Resume', resumeSchema);


// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// --- Multer Setup (no changes needed) ---
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// --- API Routes ---

// 1. Candidate Registration
app.post('/api/register', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: "Email and password are required." });

    try {
        const existingCandidate = await Candidate.findOne({ email });
        if (existingCandidate) return res.status(409).json({ message: "Email already exists." });

        const salt = await bcrypt.genSalt(10);
        const password_hash = await bcrypt.hash(password, salt);

        const newCandidate = new Candidate({ email, password_hash });
        await newCandidate.save();

        res.status(201).json({ message: "Candidate registered successfully.", candidate_id: newCandidate._id });
    } catch (error) {
        console.error('Registration Error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// 2. Profile Creation & Update (Upsert)
app.post('/api/profile', async (req, res) => {
    const { candidate_id, full_name } = req.body;
    if (!candidate_id || !full_name) return res.status(400).json({ message: "Candidate ID and full name are required." });

    try {
        const profileData = { ...req.body };
        // Use findOneAndUpdate with 'upsert: true' to create or update in one step
        const updatedProfile = await CandidateProfile.findOneAndUpdate(
            { candidate_id: candidate_id }, // find a document with this filter
            profileData, // update it with this data
            { new: true, upsert: true, runValidators: true } // options: return new doc, create if not found
        );

        res.status(201).json({ message: "Profile saved successfully.", profile: updatedProfile });
    } catch (error) {
        console.error('Profile Save Error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// 3. Resume Upload
app.post('/api/resume', upload.single('resume'), async (req, res) => {
    const { candidate_id } = req.body;
    const file = req.file;
    if (!candidate_id || !file) return res.status(400).json({ message: "Candidate ID and resume file are required." });

    try {
        const newResume = new Resume({
            candidate_id,
            file_name: file.originalname,
            file_path: `/uploads/${file.filename}`,
            file_type: file.mimetype
        });
        await newResume.save();

        res.status(201).json({ message: "Resume uploaded successfully.", resume: newResume });
    } catch (error) {
        console.error('Resume Upload Error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// --- Server Start ---
app.listen(PORT, () => console.log(`Server is running on http://localhost:${PORT}`));