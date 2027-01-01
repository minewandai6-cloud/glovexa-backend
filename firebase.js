
import { db } from "./firebase.js";

import {
  collection,
  doc,
  setDoc,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// =====================================
// GLOVEXA DATABASE
// =====================================

// Create or update a private user account
export async function createUserAccount(user, extra = {}) {
  if (!user?.uid) throw new Error("User must sign in first.");

  const userRef = doc(db, "users", user.uid);
  const existing = await getDoc(userRef);

  if (!existing.exists()) {
    await setDoc(userRef, {
      uid: user.uid,
      displayName: user.displayName || "Glovexa User",
      email: user.email || "",
      phoneNumber: user.phoneNumber || "",
      photoURL: user.photoURL || "",
      createdAt: serverTimestamp()
    });
  }

  await updatePublicProfile(user, extra);
}

// =====================================
// PUBLIC PROFILE
// =====================================

export async function updatePublicProfile(user, details = {}) {
  if (!user?.uid) throw new Error("Sign in first.");

  const profile = {
    uid: user.uid,
    displayName: details.displayName || user.displayName || "Glovexa User",
    username: details.username || "",
    photoURL: details.photoURL || user.photoURL || "",
    coverURL: details.coverURL || "",
    bio: details.bio || "",
    country: details.country || "",
    website: details.website || "",
    updatedAt: serverTimestamp()
  };

  await setDoc(
    doc(db, "public_profiles", user.uid),
    profile,
    { merge: true }
  );

  return profile;
}

export async function getPublicProfile(uid) {
  const snap = await getDoc(doc(db, "public_profiles", uid));
  return snap.exists() ? snap.data() : null;
}

// =====================================
// CREATE POSTS
// =====================================

export async function createPost(user, details) {
  if (!user?.uid) throw new Error("Sign in to publish.");

  const post = {
    authorId: user.uid,
    authorName: user.displayName || "Glovexa User",
    authorPhotoURL: user.photoURL || "",
    title: details.title || "",
    text: details.text || "",
    mediaUrl: details.mediaUrl || "",
    mediaType: details.mediaType || "text",
    privacy: details.privacy || "public",
    createdAt: serverTimestamp()
  };

  if (!["text", "image", "video", "audio"].includes(post.mediaType)) {
    throw new Error("Unsupported post type.");
  }

  if (!["public", "followers", "private"].includes(post.privacy)) {
    throw new Error("Invalid post privacy.");
  }

  const result = await addDoc(collection(db, "posts"), post);
  return result.id;
}

// =====================================
// EDIT AND DELETE POSTS
// =====================================

export async function editPost(postId, changes) {
  const allowed = ["title", "text", "mediaUrl", "mediaType", "privacy"];
  const safeChanges = {};

  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(changes, key)) {
      safeChanges[key] = changes[key];
    }
  }

  if (safeChanges.privacy &&
      !["public", "followers", "private"].includes(safeChanges.privacy)) {
    throw new Error("Invalid privacy setting.");
  }

  await updateDoc(doc(db, "posts", postId), safeChanges);
}

export async function deletePost(postId) {
  await deleteDoc(doc(db, "posts", postId));
}

// =====================================
// WORLDWIDE PUBLIC FEED
// =====================================

export async function getPublicPosts(maximum = 30) {
  const q = query(
    collection(db, "posts"),
    where("privacy", "==", "public"),
    orderBy("createdAt", "desc"),
    limit(maximum)
  );

  const result = await getDocs(q);

  return result.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));
}

// =====================================
// SAVE POSTS
// =====================================

export async function savePost(user, postId) {
  if (!user?.uid) throw new Error("Sign in first.");

  await setDoc(
    doc(db, "users", user.uid, "saved_posts", postId),
    {
      postId,
      createdAt: serverTimestamp()
    }
  );
}

export async function unsavePost(user, postId) {
  if (!user?.uid) throw new Error("Sign in first.");

  await deleteDoc(
    doc(db, "users", user.uid, "saved_posts", postId)
  );
}

// =====================================
// CREATOR SUBSCRIPTIONS
// =====================================

export async function subscribeToCreator(user, creatorId) {
  if (!user?.uid) throw new Error("Sign in first.");
  if (user.uid === creatorId) {
    throw new Error("You cannot subscribe to yourself.");
  }

  await setDoc(
    doc(db, "users", user.uid, "subscriptions", creatorId),
    {
      creatorId,
      createdAt: serverTimestamp()
    }
  );
}

export async function unsubscribeFromCreator(user, creatorId) {
  if (!user?.uid) throw new Error("Sign in first.");

  await deleteDoc(
    doc(db, "users", user.uid, "subscriptions", creatorId)
  );
}

// =====================================
// FOLLOW USERS
// =====================================

export async function followUser(user, targetId) {
  if (!user?.uid) throw new Error("Sign in first.");
  if (user.uid === targetId) throw new Error("Cannot follow yourself.");

  await setDoc(
    doc(db, "users", targetId, "followers", user.uid),
    {
      userId: user.uid,
      createdAt: serverTimestamp()
    }
  );

  await setDoc(
    doc(db, "users", user.uid, "following", targetId),
    {
      userId: targetId,
      createdAt: serverTimestamp()
    }
  );
}

export async function unfollowUser(user, targetId) {
  if (!user?.uid) throw new Error("Sign in first.");

  await deleteDoc(
    doc(db, "users", targetId, "followers", user.uid)
  );

  await deleteDoc(
    doc(db, "users", user.uid, "following", targetId)
  );
}

// =====================================
// COMMENTS
// =====================================

export async function addComment(user, postId, message) {
  if (!user?.uid) throw new Error("Sign in first.");

  const text = String(message || "").trim();

  if (!text || text.length > 2000) {
    throw new Error("Comment must be between 1 and 2000 characters.");
  }

  const result = await addDoc(collection(db, "comments"), {
    postId,
    userId: user.uid,
    userName: user.displayName || "Glovexa User",
    text,
    createdAt: serverTimestamp()
  });

  return result.id;
}

console.log("Glovexa Firestore module loaded.");
