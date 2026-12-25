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
  let uploadedThumbnailId;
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

        uploadedThumbnailId = thumbnailUpload.public_id;
        previousThumbnailId = video.thumbnailId;
        video.thumbnailUrl = thumbnailUpload.secure_url;
        video.thumbnailId = thumbnailUpload.public_id
    }

    // Update Fields
    if (title !== undefined) video.title = title;
    if (description !== undefined) video.description = description;
    if (category !== undefined) video.category = category;
    video.tags = tags ? tags.split(",") : video.tags;

    await video.save();
    uploadedThumbnailId = undefined;
    if (previousThumbnailId) {
      try {
        await cloudinary.uploader.destroy(previousThumbnailId);
      } catch (cleanupError) {
        console.error("Failed to remove previous thumbnail:", cleanupError);
      }
    }
    res.status(200).json({ message: "Video updated successfully", video });

  } catch (error) {
    if (uploadedThumbnailId) {
      try {
        await cloudinary.uploader.destroy(uploadedThumbnailId);
      } catch (cleanupError) {
        console.error("Failed to remove replacement thumbnail:", cleanupError);
      }
    }
    console.log(error);
    res
      .status(500)
      .json({ error: "something went wrong", message: error.message });
  }
});


// Delete Video
router.delete("/delete/:id", checkAuth, async(req, res) => {
    try {
        const videoId = req.params.id;

        let video = await Video.findById(videoId);

        if(!video) return res.status(404).json({error: "Video not found!"})

        if(video.user_id.toString() !== req.user_id.toString()){
            return res.status(403).json({error:"Unauthorized"})
        }

        // Delete from cloudinary
        await cloudinary.uploader.destroy(video.videoId, {resource_type:"video"});
        await cloudinary.uploader.destroy(video.thumbnailId);

        await Video.findByIdAndDelete(videoId);

        res.status(200).json({message:"Video deleted successfully"})

    } catch (error) {
        console.log(error);
        res.status(500).json({
            error:"Something went wrong",
            message: error.message
        });
    }
})


// Get All Videos
router.get("/all", async (req, res) => {
    try {
        const videos = await Video.find().sort({createdAt: -1})
        res.status(200).json(videos)
    } catch (error) {
    console.log(error);
    res
      .status(500)
      .json({ error: "something went wrong", message: error.message });
    }
})


// My Videos
router.get("/my-videos" , checkAuth , async (req , res)=>{
  try {
    const videos = await Video.find({user_id:req.user_id}).sort({createdAt:-1});
    res.status(200).json(videos)
  } catch (error) {
    console.log(error);
    res
      .status(500)
      .json({ error: "something went wrong", message: error.message });
  }
})


// Get Video by id
router.get("/:id", checkAuth, async (req, res) => {
  try {
    const videoId = req.params.id;
    const userId = req.user._id;

    // Use findByIdAndUpdate to add the user ID to the viewedBy array if not already present
    const video = await Video.findByIdAndUpdate(
      videoId,
      {
        $addToSet: { viewedBy: userId },  // Add user ID to viewedBy array, avoiding duplicates
      },
      { new: true }  // Return the updated video document
    );

    if (!video) return res.status(404).json({ error: "Video not found" });

    res.status(200).json(video);
  } catch (error) {
    console.error("Fetch Error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
});

// Get video by category
router.get("/category/:category", async (req, res) => {
  try {
    const videos = await Video.find({ category: req.params.category }).sort({ createdAt: -1 });
    res.status(200).json(videos);
  } catch (error) {
    console.error("Fetch Error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
});

router.get("/tags/:tag", async (req, res) => {
  try {
    const tag = req.params.tag;
    const videos = await Video.find({ tags: tag }).sort({ createdAt: -1 });
    res.status(200).json(videos);
  } catch (error) {
    console.error("Fetch Error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
});

// Like Video
router.post("/like", checkAuth, async (req, res) => {
    try {
        const {videoId} = req.body;

        const video = await Video.findByIdAndUpdate(videoId, {
            $addToSet:{likedBy:req.user._id},
            $pull:{disLikedBy:req.user._id}
        })

        if (!video) {
          return res.status(404).json({ error: "Video not found" });
        }

        res.status(200).json({message:"Liked the video", video})
    } catch (error) {
        console.error("Fetch Error:", error);
        res.status(500).json({ message: "Something went wrong" });
    }
})


// Dislike Video
router.post("/dislike" , checkAuth , async(req ,res)=>{
  try {
    const { videoId } = req.body;

    await Video.findByIdAndUpdate(videoId, {
      $addToSet: { disLikedBy: req.user._id},
      $pull: { likedBy: req.user._id }, // Remove from likes if previously liked
    });

    
    res.status(200).json({ message: "Disliked the video" });
  } catch (error) {
    console.error("Dislike Error:", error);
    res.status(500).json({ error: "Something went wrong" });
  }
})


export default router;
