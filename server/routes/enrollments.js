const express = require('express');
const { body, validationResult } = require('express-validator');
const { auth } = require('../middleware/auth');
const Course = require('../models/Course');
const User = require('../models/User');

const router = express.Router();

// Enroll a student in a course (POST /api/enrollments)
router.post('/', [
  auth,
  body('courseId').isMongoId().withMessage('Invalid course ID')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { courseId } = req.body;
    const userId = req.user.id;

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }

    if (course.students.includes(userId)) {
      return res.status(400).json({ message: 'Already enrolled in this course' });
    }

    course.students.push(userId);
    await course.save();

    res.json({ message: 'Enrolled successfully', courseId });
  } catch (error) {
    console.error('Enrollment error:', error);
    res.status(500).json({ message: 'Server error during enrollment' });
  }
});

// Get all courses a student is enrolled in (GET /api/enrollments/my)
router.get('/my', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const courses = await Course.find({ students: userId }).select('title description isPublished');
    res.json({ courses });
  } catch (error) {
    console.error('Fetch enrollments error:', error);
    res.status(500).json({ message: 'Server error fetching enrollments' });
  }
});

module.exports