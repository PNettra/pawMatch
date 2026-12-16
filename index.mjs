import 'dotenv/config'; // Load environment variables first

import express from 'express';
import mysql from 'mysql2/promise';
import bcrypt from 'bcrypt';
import session from 'express-session';

const app = express();

//Session Implementation
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false,
    maxAge: 1000 * 60 * 60 // 1 hour
  }
}));
//Make user data available in all views
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  next();
});

app.set('view engine', 'ejs');
app.use(express.static('public'));

//for Express to get values using POST method
app.use(express.urlencoded({ extended: true }));

//setting up database connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  connectionLimit: 10,
  waitForConnections: true
});

//routes
app.get(['/', '/home'], (req, res) => {
  res.render('index', {
    pageTitle: 'Home - PawMatch',
    currentPage: 'home',
  });
});

app.get('/pets', (req, res) => {
  res.render('pets', {
    pageTitle: 'Find Pets - PawMatch',
    currentPage: 'pets',
  });
});

/*
=============================================
  Pets API (RescueGroups)
=============================================
*/
const RESCUEGROUPS_URL = 'https://api.rescuegroups.org/v5/public';

// Helper function to turn a RescueGroups animal into a simple pet object
function buildPetObject(animal) {
  const a = animal.attributes;

  const orgs = animal.relationships?.orgs?.data ?? [];
  const organization = Array.isArray(orgs) ? orgs[0] : orgs;

  return {
    petId: animal.id,
    shelterId: organization?.id ?? 'Unknown',
    petName: a.name,
    petBreed: a.breedPrimary ?? 'Unknown',
    petAge: a.ageGroup ?? 'Unknown',
    petSize: a.sizeGroup ?? 'Unknown',
    petGender: a.sex ?? 'Unknown',
    petPhoto: a.pictureThumbnailUrl ?? null,
    petDistance: a.distance ?? null,
  };
}

// /api/pets/all - Retrieve all available pets
app.get('/api/pets/all', async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 20;

  try {
    const url = `${RESCUEGROUPS_URL}/animals/search/available/haspic/?limit=${limit}&page=${page}&include=orgs`;

    const response = await fetch(url, {
      headers: {
        Authorization: process.env.RESCUEGROUPS_API_KEY,
        'Content-Type': 'application/vnd.api+json',
      },
    });

    // A bad API key returns an empty response instead of an error
    const text = await response.text();
    if (!text) {
      return res.status(500).json({
        error: 'ERROR: Empty response from RescueGroups. Check the API key in .env.',
      });
    }

    const data = JSON.parse(text);
    const pets = (data.data ?? []).map(buildPetObject);

    res.json({
      num_pages: data.meta?.pages ?? 0,
      pets: pets,
    });
  } catch (error) {
    console.error('RescueGroups error:', error);
    res.status(500).json({ error: 'ERROR: Unable to retrieve pets.' });
  }
});

// /api/pets/filter - Search and filter pets
app.get('/api/pets/filter', async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 20;

  // Animal type goes in the URL path (e.g. /dogs/)
  const allowedTypes = ['dogs', 'cats', 'rabbits'];
  const type = allowedTypes.includes(req.query.type) ? `${req.query.type}/` : '';

  // The other filters go in the request body
  const filters = [];

  if (req.query.breed) {
    filters.push({ fieldName: 'animals.breedPrimary', operation: 'contains', criteria: req.query.breed });
  }
  if (req.query.age) {
    filters.push({ fieldName: 'animals.ageGroup', operation: 'equals', criteria: req.query.age });
  }
  if (req.query.size) {
    filters.push({ fieldName: 'animals.sizeGroup', operation: 'equals', criteria: req.query.size });
  }
  if (req.query.gender) {
    filters.push({ fieldName: 'animals.sex', operation: 'equals', criteria: req.query.gender });
  }

  // Location filter: ZIP code + radius in miles
  let filterRadius = null;

  if (req.query.zip) {
    if (!/^\d{5}$/.test(req.query.zip)) {
      return res.status(400).json({ error: 'ERROR: ZIP code must be 5 digits.' });
    }

    filterRadius = {
      miles: Number(req.query.miles) || 25,
      postalcode: req.query.zip,
    };
  }

  try {
    const url = `${RESCUEGROUPS_URL}/animals/search/available/${type}haspic/?limit=${limit}&page=${page}&include=orgs`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: process.env.RESCUEGROUPS_API_KEY,
        'Content-Type': 'application/vnd.api+json',
      },
      body: JSON.stringify({
        data: filterRadius ? { filters: filters, filterRadius: filterRadius } : { filters: filters },
      }),
    });

    const text = await response.text();
    if (!text) {
      return res.status(500).json({
        error: 'ERROR: Empty response from RescueGroups. Check the API key in .env.',
      });
    }

    const data = JSON.parse(text);
    const pets = (data.data ?? []).map(buildPetObject);

    res.json({
      num_pages: data.meta?.pages ?? 0,
      pets: pets,
    });
  } catch (error) {
    console.error('RescueGroups filter error:', error);
    res.status(500).json({ error: 'ERROR: Unable to filter pets.' });
  }
});

app.get("/dbTest", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT CURDATE()");
    res.send(rows);
  } catch (err) {
    console.error("Database error:", err);
    res.status(500).send("Database error");
  }
});//dbTest

/*
=============================================
  Bycrypt Authentication Routes
=============================================
*/
app.get("/register", (req, res) => {
  res.render("register", {
    pageTitle: "Register - PawMatch",
    currentPage: "register",
  });
});

app.get("/login", (req, res) => {
  res.render("login", {
    pageTitle: "Login - PawMatch",
    currentPage: "login",
  });
});

// Register Route
app.post('/register', async (req, res) => {
  const { first_name, last_name, email, password, phone, address, housing_type
  } = req.body;

  if (!first_name || !last_name || !email || !password || !phone || !address || !housing_type) {
    return res.status(400).json({
      error: 'All fields are required.'
    });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);

    const [result] = await pool.execute(
      `INSERT INTO users
       (first_name, last_name, email, password_hash, phone, address, housing_type)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        first_name, last_name, email, passwordHash, phone, address, housing_type
      ]
    );

    res.redirect('/');

  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email already registered' });
    }

    console.error(error);
    res.status(500).json({ error: 'Error registering user' });
  }
});

// Login Route
app.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      error: 'Email and password are required'
    });
  }

  try {
    const [rows] = await pool.execute(
      `SELECT user_id, first_name, last_name, email, password_hash, phone, address, housing_type
       FROM users
       WHERE email = ?`,
      [email]
    );

    const user = rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({
        error: 'Invalid email or password'
      });
    }

    req.session.user = {
      user_id: user.user_id,
      email: user.email,
      first_name: user.first_name
    };

    res.redirect('/');
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error logging in' });
  }
});

app.post('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Error occurred while logging out' });
    }
    res.clearCookie('connect.sid');
    res.redirect('/');
  });
});

/*
=============================================
  Appointment Scheduling Routes
=============================================
*/

app.get('/appointments', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }

  res.render('appointments', {
    pageTitle: 'Appointments - PawMatch',
    currentPage: 'appointments',
    pet_id: req.query.pet_id,
    shelter_id: req.query.shelter_id,
  });
});

// Schedule Appointment Route
app.post('/appointments', async (req, res) => {

  if (!req.session.user) {
    return res.status(401).json({
      error: 'You must be logged in to schedule an appointment.'
    });
  }

  const { user_id } = req.session.user;

  const { pet_id, shelter_id, appointment_date, appointment_time, notes
  } = req.body;

  if (!pet_id || !shelter_id || !appointment_date || !appointment_time) {
    return res.status(400).json({
      error: 'Please fill required fields.'
    });
  }

  try {

    const [result] = await pool.execute(
      `INSERT INTO appointments
       (user_id, pet_id, shelter_id, appointment_date, appointment_time, appointment_status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        user_id, pet_id, shelter_id, appointment_date, appointment_time, 'scheduled', notes || null
      ]
    );

    res.redirect('/');

  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Appointment already scheduled' });
    }

    console.error(error);
    res.status(500).json({ error: 'Error scheduling appointment' });
  }
});

//View My Appointments Route
app.get('/myAppointments', async (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }

  const { user_id } = req.session.user;

  try {
    const [appointments] = await pool.execute(
      `SELECT appointment_id, pet_id, shelter_id, appointment_date, appointment_time, appointment_status, notes
       FROM appointments
       WHERE user_id = ?`,
      [user_id]
    );

    res.render('myAppointments', {
      pageTitle: 'My Appointments - PawMatch',
      currentPage: 'myAppointments',
      appointments: appointments
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error fetching appointments' });
  }
});

//Get pet info from RescueGroups API
async function getPetInfo(petId) {

    let url = `${RESCUEGROUPS_URL}/animals/${petId}?include=pictures,species,orgs`;

    console.log("Pet ID:", petId);
    console.log("API URL:", url);

    let response = await fetch(url, {
        headers: {
            "Authorization": process.env.RESCUEGROUPS_API_KEY,
            "Content-Type": "application/vnd.api+json"
        }
    });

    console.log("API Status:", response.status);

    let text = await response.text();

    console.log("API Response:", text);

    if (text === "" || response.ok === false) {
        return null;
    }

    let data = JSON.parse(text);

    return data;
}

//Get breed info from Dog API
async function getBreedInfo(breedName) {
    if (!breedName) {
        return null;
    }

    let url = "https://dogapi.dog/api/v2/breeds";

    while (url) {
        let response = await fetch(url);

        if (!response.ok) {
            return null;
        }

        let data = await response.json();

        for (let breed of data.data) {
            if (breed.attributes.name.toLowerCase() === breedName.toLowerCase()) {
                return breed.attributes;
            }
        }
        url = data.links?.next || null;
    }
    return null;
}

//Show the pet profile
app.get("/pets/:petId", async (req, res) => {
    let petId = req.params.petId;

    let data = await getPetInfo(petId);

    if (!data) {
        return res.status(404).send("No info found on this pet!");
    }

    let pet = data.data;

    if (Array.isArray(data.data)) {
        pet = data.data[0];
    }

    if (!pet) {
        return res.status(404).send("Pet not found!");
    }

    let pictures = [];
    let species = "";
    let shelter = "";
    let breedInfo = null;

    for (let item of data.included || []) {
        if (item.type === "pictures") {
            pictures.push(item.attributes);
        }
        if (item.type === "species") {
            species = item.attributes.singular;
        }
        if (item.type === "orgs") {
            shelter = item.attributes.name;
        }
    }
    if (species === "Dog") {
        breedInfo = await getBreedInfo(
            pet.attributes.breedPrimary || pet.attributes.breedString).catch(() => null);
    }
    
    res.render("petProfile", {
        "pet": pet,
        "pictures": pictures,
        "species": species,
        "shelter": shelter,
        "breedInfo": breedInfo,
        "pageTitle": "Pet Profile - PawMatch",
        "currentPage": "pets"
    });
});

//Application Form
app.get("/application/new", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    let userId = req.session.user.user_id;

    let petId = req.query.petId;
    let petName = req.query.petName;

    res.render("newApplication", {
        "petId": petId,
        "petName": petName,
        "pageTitle": "Adoption Application - PawMatch",
        "currentPage": "pets"
    });

});

//Submitting application
app.post("/application/new", async (req, res) => {
    if (!req.session.user) {
        return res.redirect("/login");
    }

    let userId = req.session.user.user_id;
  
    let sql = `INSERT INTO adoption_applications 
               (user_id, pet_id, application_date,
                previous_pet_experience,
                household_members, work_schedule, 
                application_status, user_notes)
                VALUES (?, ?, CURDATE(), ?, ?, ?, ?, ?)`;

    let params = [
        userId,
        req.body.petId,
        req.body.experience,
        req.body.householdMembers,
        req.body.workSchedule,
        "pending",
        req.body.userNotes || ""
    ];

    await pool.query(sql, params);
    res.redirect("/applications?message=added")
});

//Get applications
app.get("/applications", async (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    let userId = req.session.user.user_id;

    let sql = `SELECT *,
        DATE_FORMAT(application_date, '%Y-%m-%d') AS dateFormatted
        FROM adoption_applications
        WHERE user_id = ?
        ORDER BY application_date DESC`;

    let [rows] = await pool.query(sql, [userId]);

    res.render("applicationList", {
        "applications": rows,
        "message": req.query.message,
        "pageTitle": "My Applications - PawMatch",
        "currentPage": "applications"
    });

});

//Edit application
app.get("/application/edit", async (req, res) => {
    if (!req.session.user) {
        return res.redirect("/login");
    }

    let userId = req.session.user.user_id;
  
    let applicationId = req.query.applicationId;

    let sql = `SELECT * FROM adoption_applications
               WHERE application_id = ?
               AND user_id = ?`;

    let params = [applicationId, userId];

    let [rows] = await pool.query(sql, params);

    if (rows.length === 0) {
        return res.status(404).send("No application found!");
    }

    res.render("editApplication", {
        "applicationInfo": rows,
        "pageTitle": "Edit Application - PawMatch",
        "currentPage": "applications"
    });
});

//Update the application
app.post("/application/edit", async (req, res) => {
    if (!req.session.user) {
        return res.redirect("/login");
    }

    let userId = req.session.user.user_id;

    let sql = `UPDATE adoption_applications
        SET previous_pet_experience = ?,
        household_members = ?,
        work_schedule = ?,
        user_notes = ?,
        application_status = ?
        WHERE application_id = ?
        AND user_id = ?
        AND LOWER(application_status) = 'pending'`;

    let params = [
        req.body.experience,
        req.body.householdMembers,
        req.body.workSchedule,
        req.body.userNotes || "",
        req.body.applicationStatus,
        req.body.applicationId,
        userId
    ];

    let [result] = await pool.query(sql, params);

    if (result.affectedRows === 0) {
        return res.send("Application cannot be updated!");
    }

    res.redirect("/applications?message=updated");

});

app.listen(3000, () => {
  console.log("Express server running")
})