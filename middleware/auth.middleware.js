import jwt from "jsonwebtoken";

export const checkAuth = (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(" ")[1]

        if(!token){
            return res.status(401).json({error:"No token is provided"})
        }

        //decode
        const decodedUser = jwt.verify(token, process.env.JWT_TOKEN);

        req.user = decodedUser;
        req.user_id = decodedUser._id;
        next();

    } catch (error) {
        console.log(error);
        return res.status(401).json({ error: "Invalid or expired token" });
    }
}
