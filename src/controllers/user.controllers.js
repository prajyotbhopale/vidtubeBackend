import { asyncHandler } from "../utils/asyncHandler.js";
import { uploadOnCloudinary, deleteFromCloudinary } from "../utils/cloudinary.js";
import { User } from "../models/user.models.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const registerUser = asyncHandler(async (req, res) => {

    // DEBUG LOGS (Very important)
    console.log("FILES RECEIVED:", req.files);
    console.log("BODY RECEIVED:", req.body);

    const { fullname, email, username, password } = req.body;

    // Validation
    if ([fullname, email, username, password].some((field) => !field || field.trim() === "")) {
        throw new ApiError(400, "All fields are required");
    }

    // Check existing user
    const existedUser = await User.findOne({
        $or: [{ username }, { email }]
    });

    if (existedUser) {
        throw new ApiError(409, "User with email or username already exists");
    }

    // ------------ MULTER FILE PATHS ------------
    const avatarLocalPath = req.files?.avatar?.[0]?.path;
    const coverLocalPath = req.files?.coverImage?.[0]?.path;

    console.log("AVATAR PATH:", avatarLocalPath);
    console.log("COVER PATH:", coverLocalPath);

    // Avatar is required
    if (!avatarLocalPath) {
        throw new ApiError(400, "Avatar is missing");
    }

    // ------------ UPLOAD AVATAR ------------
    let avatar;
    try {
        avatar = await uploadOnCloudinary(avatarLocalPath);
        if (!avatar) throw new Error("Cloudinary avatar upload failed");
        console.log("Uploaded avatar:", avatar);
    } catch (error) {
        console.log("Error uploading avatar:", error);
        throw new ApiError(500, "Error uploading avatar");
    }

    // ------------ UPLOAD COVER IMAGE (OPTIONAL) ------------
    let coverImage = "";
    if (coverLocalPath) {
        try {
            coverImage = await uploadOnCloudinary(coverLocalPath);
            if (!coverImage) throw new Error("Cloudinary cover upload failed");
            console.log("Uploaded cover image:", coverImage);
        } catch (error) {
            console.log("Error uploading cover image:", error);
            throw new ApiError(500, "Error uploading cover image");
        }
    }

    // ------------ CREATE USER IN DB ------------
    try {
        const user = await User.create({
            fullname,
            avatar: avatar.url,
            coverImage: coverImage?.url || "",
            email,
            password,
            username: username.toLowerCase(),
        });

        const createdUser = await User.findById(user._id).select("-password -refreshToken");

        if (!createdUser) {
            throw new ApiError(500, "User creation failed");
        }

        return res.status(201).json(
            new ApiResponse(201, createdUser, "User registered successfully")
        );

    } catch (error) {
        console.log("User creation failed:", error);

        // Cleanup Cloudinary only if upload happened
        if (avatar?.public_id) await deleteFromCloudinary(avatar.public_id);
        if (coverImage?.public_id) await deleteFromCloudinary(coverImage.public_id);

        throw new ApiError(500, error.message || "Something went wrong while creating the user");
    }
});

export { registerUser };
