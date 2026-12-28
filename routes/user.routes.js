import express from "express";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import User from "../models/user.model.js";
import cloudinary from "../config/cloudinary.js";
import { checkAuth } from "../middleware/auth.middleware.js";

const router = express.Router();

router.post("/signup", async (req, res) => {
  try {
    console.log("incomming request");

    const hashedPassword = await bcrypt.hash(req.body.password, 10);
    console.log(hashedPassword);

    const uploadImage = await cloudinary.uploader.upload(
      req.files.logoUrl.tempFilePath,
    );

    console.log("IMAGE: ", uploadImage);

    const newUser = new User({
      _id: new mongoose.Types.ObjectId(),
      email: req.body.email,
      password: hashedPassword,
      channelName: req.body.channelName,
      phone: req.body.phone,
      logoUrl: uploadImage.secure_url,
      logoId: uploadImage.public_id,
    });

    let user = await newUser.save();

    res.status(201).json({
      user,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      error: "Something Went Wrong!",
      message: error.message,
    });
  }
});

router.post("/login", async (req, res) => {
  try {
    const existingUser = await User.findOne({ email: req.body.email });

    if (!existingUser) {
      return res.status(404).json({ message: "User Not Found." });
    }

    const isValid = await bcrypt.compare(
      req.body.password,
      existingUser.password,
    );

    if (!isValid) {
      return res.status(500).json({ message: "Invalid credentials" });
    }

    const token = jwt.sign(
      {
        _id: existingUser._id,
        channelName: existingUser.channelName,
        email: existingUser.email,
        phone: existingUser.phone,
        logoId: existingUser.logoId,
      },
      process.env.JWT_TOKEN,
      { expiresIn: "10d" },
    );

    res.status(200).json({
        _id: existingUser._id,
        channelName: existingUser.channelName,
        email: existingUser.email,
        phone: existingUser.phone,
        logoId: existingUser.logoId,
        logoUrl: existingUser.logoUrl,
        token:token,
        subscribers: existingUser.subscribers,
        subscribedChannels: existingUser.subscribedChannels
    })
  } catch (error) {
    console.log(error);
    res.status(500).json({
      error: "Something Went Wrong!",
      message: error.message,
    });
  }
});


router.put("/update-profile", checkAuth, async (req, res) => {
  let uploadedLogoId;
  try {
    const {channelName, phone} = req.body;

    // Make sure the authenticated user still exists.
    const existingUser = await User.findById(req.user._id);
    if (!existingUser) {
      return res.status(404).json({ error: "User not found" });
    }

    // Only include fields the client sent, so omitted values stay unchanged.
    const updatedData = {};
    if (channelName !== undefined) updatedData.channelName = channelName;
    if (phone !== undefined) updatedData.phone = phone;

    // Upload a replacement logo when one was included in the request.
    if(req.files && req.files.logoUrl){
      const uploadedImage = await cloudinary.uploader.upload(req.files.logoUrl.tempFilePath);
      uploadedLogoId = uploadedImage.public_id;
      updatedData.logoUrl = uploadedImage.secure_url;
      updatedData.logoId = uploadedImage.public_id;
    }

    // Save changes and enforce the model's validation rules.
    const updatedUser = await User.findByIdAndUpdate(req.user._id, updatedData, {
      new: true,
      runValidators: true,
    });

    if (!updatedUser) {
      if (uploadedLogoId) {
        await cloudinary.uploader.destroy(uploadedLogoId);
        uploadedLogoId = undefined;
      }
      return res.status(404).json({ error: "User not found" });
    }

    // Remove the old logo after the database update succeeds.
    if (uploadedLogoId) {
      const previousLogoId = existingUser.logoId;
      uploadedLogoId = undefined;
      if (previousLogoId) {
        try {
          await cloudinary.uploader.destroy(previousLogoId);
        } catch (cleanupError) {
          console.error("Failed to remove previous profile logo:", cleanupError);
        }
      }
    }

    // Keep the password out of the response.
    const safeUser = updatedUser.toObject();
    delete safeUser.password;
    res.status(200).json({
      message: "Profile updated successfully.",
      updatedUser: safeUser
    });

  } catch (error) {
    // If saving failed after an upload, remove the unused new logo.
    if (uploadedLogoId) {
      try {
        await cloudinary.uploader.destroy(uploadedLogoId);
      } catch (cleanupError) {
        console.error("Failed to remove uploaded profile logo:", cleanupError);
      }
    }
    console.log(error);
    res.status(500).json({
      error: "Something went wrong",
      message: error.message
    });
  }
})


router.post("/subscribe", checkAuth, async (req, res) => {
  try {
    const { channelId } = req.body;

    if (!mongoose.isValidObjectId(channelId)) {
      return res.status(400).json({ error: "A valid channelId is required" });
    }

    if (new mongoose.Types.ObjectId(channelId).equals(req.user_id)) {
      return res.status(400).json({ error: "You cannot subscribe to your own channel" });
    }

    // Confirm the channel exists before recording the subscription.
    const channel = await User.findById(channelId);
    if (!channel) {
      return res.status(404).json({ error: "Channel not found" });
    }

    // Add only once so repeated requests do not inflate the subscriber count.
    const subscriberUpdate = await User.updateOne(
      {
        _id: req.user_id,
        subscribedChannels: { $ne: channel._id },
      },
      { $addToSet: { subscribedChannels: channel._id } },
    );

    if (subscriberUpdate.modifiedCount > 0) {
      await User.updateOne({ _id: channel._id }, { $inc: { subscribers: 1 } });
      return res.status(200).json({ message: "Subscribed successfully" });
    }

    const subscriberExists = await User.exists({ _id: req.user_id });
    if (!subscriberExists) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.status(200).json({ message: "Already subscribed to this channel" });
  } catch (error) {
    console.error("Subscribe Error:", error);
    res.status(500).json({
      error: "Something went wrong",
      message: error.message,
    });
  }
});

export default router;
