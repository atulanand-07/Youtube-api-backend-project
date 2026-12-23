import jwt from "jsonwebtoken";

export const checkAuth = async(req, res) => {
    try {
        const token = req.headers.authorization?.split(" ")[1]

        if(!token){
            return res.status(401).json({error:"No token is provided"})
        }

        //decode
        const decodedUser = jwt.verify(token, process.env.JWT_TOKEN);

        req.user = decodedUser;
        next();

    } catch (error) {
        console.log(error);
        res.status(500).json({
            error: "Something Went Wrong!",
            message: error.message
        })
    }
}