import express from "express";
import mongoose from "mongoose";

import Video from "../models/video.model.js";
import cloudinary from "../config/cloudinary.js";
import { checkAuth } from "../middleware/auth.middleware.js";

const router = express.Router();

// Upload Video
router.post("/upload", checkAuth, async (req, res) => {
  try {
    const { title, description, category, tags } = req.body;
    if (!req.files?.video || !req.files?.thumbnail) {
      return res.status(400).json({
        error: "Video and Thumbnail are required.",
      });
    }

    const videoUpload = await cloudinary.uploader.upload(
      req.files.video.tempFilePath,
      {
        resource_type: "video",
        folder: "videos",
      },
    );

    const thumbnailUpload = await cloudinary.uploader.upload(
      req.files.thumbnail.tempFilePath,
      {
        folder: "thumbnails",
      },
    );

    const newVideo = new Video({
      _id: new mongoose.Types.ObjectId(),
      title,
      description,
      user_id: req.user_id,
      videoUrl: videoUpload.secure_url,
      videoId: videoUpload.public_id,
      thumbnailUrl: thumbnailUpload.secure_url,
      thumbnailId: thumbnailUpload.public_id,
      category,
      tags: tags ? tags.split(",") : [],
    });

    await newVideo.save();

    res
      .status(201)
      .json({ message: "Video Uploaded Successfully", video: newVideo });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      error: "Something Went Wrong!",
      message: error.message,
    });
  }
});


// Update Video (no video change, only metadata and thumbnail change)
router.put("/update/:id", checkAuth, async (req, res) => {
  try {
    const {title, description, category, tags} = req.body;
    const videoId = req.params.id;

    // find video by id
    let video = await Video.findById(videoId);
    if(!video){
        return res.status(404).json({error: "Video NOT FOUND!"})
    }

    if(video.user_id.toString() !== req.user_id.toString()){
        return res.status(403).json({error:"unauthorized"})
    }

    let previousThumbnailId;
    if(req.files && req.files.thumbnail){
        const thumbnailUpload = await cloudinary.uploader.upload(req.files.thumbnail.tempFilePath, {
            folder: "thumbnails"
        })

        previousThumbnailId = video.thumbnailId;
        video.thumbnailUrl = thumbnailUpload.secure_url;
        video.thumbnailId = thumbnailUpload.public_id
    }

    // Update Fields
    video.title = title || video.title;
    video.description = description || video.description;
    video.category = category || video.category;
    video.tags = tags ? tags.split(",") : video.tags;

    await video.save();
    if (previousThumbnailId) {
      try {
        await cloudinary.uploader.destroy(previousThumbnailId);
      } catch (cleanupError) {
        console.error("Failed to remove previous thumbnail:", cleanupError);
      }
    }
    res.status(200).json({ message: "Video updated successfully", video });

  } catch (error) {
    console.log(error);
    res
      .status(500)
      .json({ error: "something went wrong", message: error.message });
  }
});

export default router;
