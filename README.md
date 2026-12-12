# Gymratting

A fitness tracker web app (PWA): workout plans, workout sessions, history and analytics. Data is stored on Supabase, sign-in is passwordless (email code).

## 🤖 Turn a workout plan into JSON with AI

You can import a plan into the app from a `.json` file. To create that file from a photo, PDF or text of your plan, use an AI assistant (ChatGPT, Claude, Gemini…).

### How to do it

1. **Copy the prompt** below. Tap the copy icon in the top-right corner of the box (on GitHub it also works from a phone).
2. **Paste it** into the AI chat and **attach** your plan (photo, screenshot, PDF or text).
3. **Save the answer as a `.json` file.** ChatGPT and Claude can give you a file to download directly, because the prompt asks for one. Otherwise copy the text and save it as `plan.json`.
4. In the app go to **Plans → Import** and pick the file.

### The prompt

```text
Convert the workout plan I attach into a JSON file I can import into my fitness app.

RULES
1. Allowed values (use exactly these, in English):
   - category: Chest, Back, Biceps, Triceps, Legs, Shoulders, Cardio, Core
   - exerciseType: Strength, Cardio
2. Pick the category that fits each exercise best (e.g. Hack Squat -> Legs).
3. Keep each exercise name exactly as written in the plan.
4. Strength exercises:
   - numberOfSets = number of working sets only.
   - numberOfWarmupSets = number of warm-up sets. Leave it out if there are none.
   - repRange = the rep target as text, e.g. "8-12" or "10".
5. Cardio exercises: use exerciseType Cardio and put the target time in minutes in "duration" (a number). No sets or reps.
6. notes (optional):
   - If there are warm-up sets, write their instructions as one string with numbered items in brackets, e.g. "[1. 40-50% load x 12-15 rep], [2. 65% load x 5-6 rep]".
   - Also add any other execution notes from the plan (tempo, rest, technique).
   - Leave notes out if there is nothing to say.
7. If the attachment contains more than one workout day, make one separate JSON file per day, named after the day.

OUTPUT
Give me the result as a downloadable .json file. If you can't create files, reply with only the raw JSON and nothing else.

Use exactly this structure:
{
  "name": "Workout name",
  "exercises": [
    {
      "exercise": {
        "name": "Hack Squat",
        "category": "Legs",
        "exerciseType": "Strength"
      },
      "planDetails": {
        "numberOfWarmupSets": 2,
        "numberOfSets": 3,
        "repRange": "8-12",
        "notes": "[1. 40-50% load x 12-15 rep], [2. 65% load x 5-6 rep]"
      }
    },
    {
      "exercise": {
        "name": "Treadmill",
        "category": "Cardio",
        "exerciseType": "Cardio"
      },
      "planDetails": {
        "duration": 15
      }
    }
  ]
}

Now process the plan I attached.
```

> **Tip:** if an exercise in the file has the same name as one you already have in the app (capital letters don't matter), the app reuses it instead of creating a duplicate.

## Run locally

**Prerequisites:** Node.js

1. Install dependencies: `npm install`
2. Create a `.env.local` file with your Supabase project's values:
   ```
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon key>
   ```
   To try the app without signing in, add `VITE_MOCK_USER_ENABLED=true` (works only with `npm run dev`).
3. Start the app: `npm run dev`

## Deploy

The app is deployed on Vercel from the `main` branch. The `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` environment variables must be set on the Vercel project.
