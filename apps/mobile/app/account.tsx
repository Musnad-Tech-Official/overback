import {Redirect} from 'expo-router';
// Keep the existing protected route as the post-login entry; one canonical account experience.
export default function Account(){return <Redirect href="/my-shop"/>;}
