
// Student Service Portal
// This app is intentionally server-side. No client JS is doing the real work.
// Request flow is simple: render form -> validate -> process -> render result.

const express = require('express');
const path = require('path');
const fileUpload = require('express-fileupload');
const { check, validationResult } = require('express-validator');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Static CSS only. Keeps the browser side light.
app.use(express.static(path.join(__dirname, 'public')));

// Parse regular form fields from POST requests.
app.use(express.urlencoded({ extended: false }));

// File upload middleware with a basic size cap.
app.use(fileUpload({
  limits: { fileSize: 5 * 1024 * 1024 },
  abortOnLimit: true
}));

function emptyFormData() {
  // Used for the first render and for keeping the form predictable after errors.
  return {
    fullName: '',
    studentId: '',
    email: '',
    programName: '',
    serviceType: '',
    urgency: '',
    description: '',
    contactMethod: ''
  };
}

function getEstimatedResponse(serviceType, urgency) {
  // Kept as a helper so the route does not become a mess.
  if (serviceType === 'ID Card Replacement') return urgency === 'High' ? '1 business day' : '1–3 business days';
  if (serviceType === 'Enrollment Letter') return urgency === 'High' ? '1–2 business days' : '2–3 business days';
  if (serviceType === 'Timetable Help' || serviceType === 'Academic Support') return urgency === 'High' ? 'Same day' : 'Same day or next business day';
  if (serviceType === 'Technical Help') return urgency === 'High' ? 'Within 4 hours' : 'Within 1 business day';
  return '2–3 business days';
}

function getServiceFee(serviceType) {
  // Simple fee rules are enough to prove server-side processing.
  if (serviceType === 'ID Card Replacement') return 25;
  if (serviceType === 'Enrollment Letter') return 10;
  return 0;
}

function getStatusMessage(serviceType, urgency) {
  if (serviceType === 'Technical Help' && urgency === 'High') return 'Priority technical support has been assigned.';
  if (serviceType === 'Academic Support') return 'An advisor will review your academic support request.';
  if (serviceType === 'Timetable Help') return 'Your timetable issue will be reviewed by student services.';
  return 'Your request has been received and is under review.';
}

function buildImageDataUrl(file) {
  // Render the uploaded image from memory instead of pretending local disk storage is reliable on Vercel.
  const allowedImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (!allowedImageTypes.includes(file.mimetype)) return null;
  return `data:${file.mimetype};base64,${file.data.toString('base64')}`;
}

app.get('/', (req, res) => {
  res.render('home', { pageTitle: 'Student Service Portal - Home', currentPage: 'home' });
});

app.get('/about', (req, res) => {
  res.render('about', { pageTitle: 'Student Service Portal - About', currentPage: 'about' });
});

app.get('/request', (req, res) => {
  res.render('request', {
    pageTitle: 'Student Service Portal - Service Request',
    currentPage: 'request',
    errors: [],
    data: emptyFormData()
  });
});

app.post('/request', [
  // Server-side validation is the point here. The browser is not the source of truth.
  check('fullName').trim().notEmpty().withMessage('Student full name is required'),
  check('studentId').trim().matches(/^\d{3}-\d{3}-\d{4}$/).withMessage('Student ID must use the format XXX-XXX-XXXX'),
  check('email').trim().notEmpty().withMessage('Email address is required').bail().isEmail().withMessage('Email address is not valid'),
  check('programName').trim().notEmpty().withMessage('Program name is required'),
  check('serviceType').notEmpty().withMessage('Please select a service type'),
  check('urgency').notEmpty().withMessage('Please select an urgency level'),
  check('description').trim().notEmpty().withMessage('Request description is required'),
  check('contactMethod').notEmpty().withMessage('Please select a preferred contact method')
], (req, res) => {
  const errors = validationResult(req).array();

  // Preserve entered values on error. Making someone refill the whole form is needless friction.
  const data = {
    fullName: req.body.fullName || '',
    studentId: req.body.studentId || '',
    email: req.body.email || '',
    programName: req.body.programName || '',
    serviceType: req.body.serviceType || '',
    urgency: req.body.urgency || '',
    description: req.body.description || '',
    contactMethod: req.body.contactMethod || ''
  };

  // Files are validated separately because they do not live in req.body.
  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  const uploadedFile = req.files ? req.files.studentCard : null;

  if (!uploadedFile) {
    errors.push({ msg: 'Please upload a student card image' });
  } else if (!allowedTypes.includes(uploadedFile.mimetype)) {
    errors.push({ msg: 'Uploaded file must be JPG, JPEG, PNG, GIF, or WEBP' });
  }

  if (errors.length > 0) {
    return res.status(400).render('request', {
      pageTitle: 'Student Service Portal - Service Request',
      currentPage: 'request',
      errors,
      data
    });
  }

  // Processing section. This is where the app proves it is more than a static form.
  const serviceFee = getServiceFee(data.serviceType);
  const estimatedResponse = getEstimatedResponse(data.serviceType, data.urgency);
  const statusMessage = getStatusMessage(data.serviceType, data.urgency);
  const submittedAt = new Date().toLocaleString('en-CA', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
  const requestNumber = 'SSR-' + Date.now().toString().slice(-6);

  const result = {
    ...data,
    requestNumber,
    submittedAt,
    estimatedResponse,
    serviceFee,
    statusMessage,
    fileName: uploadedFile.name,
    imageDataUrl: buildImageDataUrl(uploadedFile),
    summaryMessage: `${data.fullName}, your ${data.serviceType.toLowerCase()} request has been submitted. We will contact you by ${data.contactMethod.toLowerCase()} and aim to respond ${estimatedResponse.toLowerCase()}.`
  };

  res.render('result', {
    pageTitle: 'Student Service Portal - Confirmation',
    currentPage: '',
    result
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
