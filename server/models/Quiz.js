const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const quizSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Quiz title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Quiz description is required'],
    trim: true
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: [true, 'Course is required']
  },
  lesson: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Lesson'
  },
  instructor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Instructor is required']
  },
  questions: {
    type: [{
      questionText: {
        type: String,
        required: true,
        trim: true
      },
      questionType: {
        type: String,
        enum: ['multiple-choice', 'true-false', 'short-answer', 'essay', 'matching', 'fill-blank'],
        required: true
      },
      points: {
        type: Number,
        required: true,
        min: [1, 'Points must be at least 1'],
        default: 1
      },
      options: [{
        text: String,
        isCorrect: Boolean,
        explanation: String
      }],
      correctAnswer: String, // For short-answer, essay, fill-blank
      correctAnswers: [String], // For multiple correct answers
      matchingPairs: [{
        left: String,
        right: String
      }],
      fillBlanks: [{
        text: String,
        answer: String,
        caseSensitive: {
          type: Boolean,
          default: false
        }
      }],
      explanation: String,
      difficulty: {
        type: String,
        enum: ['easy', 'medium', 'hard'],
        default: 'medium'
      },
      tags: [String]
    }],
    validate: {
      validator: function(questions) {
        return questions && questions.length > 0;
      },
      message: 'Quiz must have at least one question'
    }
  },
  totalPoints: {
    type: Number,
    required: true,
    min: [1, 'Total points must be at least 1']
  },
  timeLimit: {
    type: Number, // in minutes, 0 = no time limit
    min: [0, 'Time limit cannot be negative'],
    default: 0
  },
  passingScore: {
    type: Number,
    min: [0, 'Passing score cannot be negative'],
    max: [100, 'Passing score cannot exceed 100%'],
    default: 60
  },
  maxAttempts: {
    type: Number,
    min: [1, 'Max attempts must be at least 1'],
    default: 1
  },
  shuffleQuestions: {
    type: Boolean,
    default: false
  },
  shuffleOptions: {
    type: Boolean,
    default: false
  },
  showCorrectAnswers: {
    type: Boolean,
    default: true
  },
  showExplanations: {
    type: Boolean,
    default: true
  },
  allowReview: {
    type: Boolean,
    default: true
  },
  startDate: {
    type: Date,
    required: [true, 'Start date is required']
  },
  endDate: {
    type: Date,
    required: [true, 'End date is required'],
    validate: {
      validator: function(endDate) {
        return !this.startDate || endDate > this.startDate;
      },
      message: 'End date must be after start date'
    }
  },
  isPublished: {
    type: Boolean,
    default: false
  },
  isActive: {
    type: Boolean,
    default: true
  },
  settings: {
    requirePassword: {
      type: Boolean,
      default: false
    },
    passwordHash: String, // Store hashed password instead of plain text
    allowBacktracking: {
      type: Boolean,
      default: true
    },
    showProgress: {
      type: Boolean,
      default: true
    },
    showTimer: {
      type: Boolean,
      default: true
    },
    autoSubmit: {
      type: Boolean,
      default: true
    },
    preventCheating: {
      type: Boolean,
      default: false
    }
  },
  statistics: {
    totalAttempts: {
      type: Number,
      default: 0
    },
    averageScore: {
      type: Number,
      default: 0
    },
    passRate: {
      type: Number,
      default: 0
    },
    completionRate: {
      type: Number,
      default: 0
    }
  }
}, {
  timestamps: true
});

// Indexes
quizSchema.index({ course: 1, startDate: 1 });
quizSchema.index({ instructor: 1, createdAt: -1 });
quizSchema.index({ isPublished: 1, isActive: 1 });
quizSchema.index({ startDate: 1, endDate: 1 });

// Virtual for status
quizSchema.virtual('status').get(function() {
  const now = new Date();
  if (!this.isPublished) return 'draft';
  if (!this.isActive) return 'inactive';
  if (now < this.startDate) return 'scheduled';
  if (now > this.endDate) return 'expired';
  return 'active';
});

// Virtual for time remaining
quizSchema.virtual('timeRemaining').get(function() {
  const now = new Date();
  const timeDiff = this.endDate - now;
  if (timeDiff <= 0) return 0;
  return timeDiff;
});

// Method to check if quiz is available for taking
quizSchema.methods.isAvailableForTaking = function() {
  const now = new Date();
  return this.isPublished && this.isActive && now >= this.startDate && now <= this.endDate;
};

// Method to calculate total points
quizSchema.methods.calculateTotalPoints = function() {
  return this.questions.reduce((total, question) => total + question.points, 0);
};

// Method to set password (hashed)
quizSchema.methods.setPassword = async function(password) {
  if (password) {
    this.settings.passwordHash = await bcrypt.hash(password, 12);
    this.settings.requirePassword = true;
  }
};

// Method to verify password
quizSchema.methods.verifyPassword = async function(password) {
  if (!this.settings.requirePassword || !this.settings.passwordHash) {
    return true;
  }
  return await bcrypt.compare(password, this.settings.passwordHash);
};

// Pre-save middleware to calculate total points and validate dates
quizSchema.pre('save', function(next) {
  // Calculate total points
  if (this.questions && this.questions.length > 0) {
    this.totalPoints = this.calculateTotalPoints();
  }
  
  // Validate date logic
  if (this.startDate && this.endDate && this.startDate >= this.endDate) {
    return next(new Error('Start date must be before end date'));
  }
  
  next();
});

// Method to get shuffled questions (returns copy, doesn't modify original)
quizSchema.methods.getShuffledQuestions = function() {
  let questions = [...this.questions];
  if (this.shuffleQuestions) {
    questions = questions.sort(() => Math.random() - 0.5);
  }
  return questions;
};

// Method to get questions with shuffled options (returns copy, doesn't modify original)
quizSchema.methods.getQuestionsWithShuffledOptions = function() {
  let questions = [...this.questions];
  if (this.shuffleOptions) {
    questions = questions.map(question => {
      if (question.questionType === 'multiple-choice' && question.options) {
        return {
          ...question.toObject(),
          options: [...question.options].sort(() => Math.random() - 0.5)
        };
      }
      return question;
    });
  }
  return questions;
};

// Method to get quiz for student (with shuffling applied)
quizSchema.methods.getQuizForStudent = function() {
  let questions = this.getShuffledQuestions();
  questions = this.getQuestionsWithShuffledOptions();
  
  // Remove correct answers and explanations if not allowed to show
  if (!this.showCorrectAnswers || !this.showExplanations) {
    questions = questions.map(question => {
      const cleanQuestion = { ...question.toObject() };
      
      if (!this.showCorrectAnswers) {
        delete cleanQuestion.correctAnswer;
        delete cleanQuestion.correctAnswers;
        if (cleanQuestion.options) {
          cleanQuestion.options = cleanQuestion.options.map(option => ({
            text: option.text,
            // Remove isCorrect flag
          }));
        }
      }
      
      if (!this.showExplanations) {
        delete cleanQuestion.explanation;
        if (cleanQuestion.options) {
          cleanQuestion.options = cleanQuestion.options.map(option => ({
            text: option.text,
            isCorrect: option.isCorrect
          }));
        }
      }
      
      return cleanQuestion;
    });
  }
  
  return questions;
};

// Ensure virtuals are included in JSON output
quizSchema.set('toJSON', { virtuals: true });
quizSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Quiz', quizSchema);
