import 'dotenv/config'; // Load environment variables first

import express from 'express';
import mysql from 'mysql2/promise';

const app = express();

app.set('view engine', 'ejs');
app.use(express.static('public'));

//for Express to get values using POST method
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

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

/*
=============================================
  Pets API (RescueGroups)
=============================================
*/
const RESCUEGROUPS_URL = 'https://api.rescuegroups.org/v5/public';

// Helper function to turn a RescueGroups animal into a simple pet object
function buildPetObject(animal) {
  const a = animal.attributes;

  return {
    petId: animal.id,
    petName: a.name,
    petBreed: a.breedPrimary ?? 'Unknown',
    petAge: a.ageGroup ?? 'Unknown',
    petSize: a.sizeGroup ?? 'Unknown',
    petGender: a.sex ?? 'Unknown',
    petPhoto: a.pictureThumbnailUrl ?? null,
  };
}

// /api/pets/all - Retrieve all available pets
app.get('/api/pets/all', async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 20;

  try {
    const url = `${RESCUEGROUPS_URL}/animals/search/available/haspic/?limit=${limit}&page=${page}`;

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

app.get("/dbTest", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT CURDATE()");
    res.send(rows);
  } catch (err) {
    console.error("Database error:", err);
    res.status(500).send("Database error");
  }
});//dbTest

app.listen(3000, () => {
  console.log("Express server running")
})