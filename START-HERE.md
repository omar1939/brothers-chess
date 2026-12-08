# START HERE — BrotherChess Beginner Deployment Guide

Welcome to **BrotherChess**! This guide shows you how to put your private online multiplayer chess website on the internet for **free** (no credit card required, no terminal/coding commands needed) so you and your brother can play from two different locations.

---

## Step 1: Extract the ZIP File
1. Right-click `BrotherChess.zip` and click **Extract All...** (on Mac, just double-click `BrotherChess.zip`).
2. Open the extracted `BrotherChess` folder. Make sure you see `package.json`, `server.js`, `render.yaml`, and the `public` folder inside.

---

## Step 2: Upload the Files to GitHub (Free)
1. Go to [https://github.com](https://github.com) and create a free account (or sign in).
2. Click the **+** button in the top-right corner and choose **New repository**.
3. Name it `brotherchess` and click **Create repository**.
4. Click the blue link **uploading an existing file**.
5. Drag **all files and folders** from inside the extracted `BrotherChess` folder (`package.json`, `server.js`, `render.yaml`, and the `public` folder) into the browser window.
6. Click the green **Commit changes** button.

---

## Step 3: Deploy Free on Render.com (No Credit Card Required)
1. Go to [https://render.com](https://render.com) and click **Get Started for Free** -> **Sign in with GitHub**.
2. Click **New +** -> **Web Service**.
3. Click **Connect** next to your `brotherchess` repository.
4. Enter these exact settings:
   - **Name**: `brotherchess`
   - **Language / Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Instance Type**: **Free ($0 / month)**
5. Click **Deploy Web Service** and wait ~2 minutes until the status turns green (**Live**).
6. Click your live link at the top left (e.g., `https://brotherchess.onrender.com`).

> **Note about Render's Free Tier:** After 15 minutes of inactivity, Render puts free services to sleep. When you open the link later, it takes ~30–50 seconds to wake up—just wait a moment and your site will load right up!

---

## Step 4: Play With Your Brother
1. Enter your name, select your preferred time control (**1, 3, 5, 10, 15, or 30 min**) and increment, and click **Create Private Room**.
2. Click **Copy Link** and send it to your brother.
3. When he opens the link and enters his name, the match starts immediately with real-time synchronized clocks, move history, draw offers, undo requests, and instant rematches!
