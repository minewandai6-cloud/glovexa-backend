
import { db } from "./firebase.js";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  runTransaction
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// ============================================
// GLOVEXA V4 — DATABASE FUNCTIONS
// ============================================

function requireUser(user) {
  if (!user?.uid) {
    throw new Error("Please sign in first.");
  }
  return user.uid;
}

function cleanText(value, maximum = 5000) {
  return String(value ?? "").trim().slice(0, maximum);
}

// ============================================
// USER ACCOUNTS AND PROFILES
// ============================================

export async function createUserAccount(user, extra = {}) {
  const uid = requireUser(user);
  const userRef = doc(db, "users", uid);
  const existing = await getDoc(userRef);

  if (!existing.exists()) {
    await setDoc(userRef, {
      uid,
      displayName: cleanText(
        extra.displayName || user.displayName || "Glovexa User",
        80
      ),
      email: user.email || "",
      phoneNumber: user.phoneNumber || "",
      photoURL: user.photoURL || "",
      createdAt: serverTimestamp()
    });
  }

  await updatePublicProfile(user, extra);
}

export async function updatePublicProfile(user, details = {}) {
  const uid = requireUser(user);

  const profile = {
    uid,
    displayName: cleanText(
      details.displayName || user.displayName || "Glovexa User",
      80
    ),
    username: cleanText(
      details.username || user.email?.split("@")[0] || uid.slice(0, 12),
      30
    ),
    photoURL: cleanText(details.photoURL || user.photoURL, 2000),
    coverURL: cleanText(details.coverURL, 2000),
    bio: cleanText(details.bio, 300),
    country: cleanText(details.country, 80),
    website: cleanText(details.website, 300),
    updatedAt: serverTimestamp()
  };

  await setDoc(
    doc(db, "public_profiles", uid),
    profile,
    { merge: true }
  );

  return profile;
}

export async function getPublicProfile(uid) {
  const snapshot = await getDoc(
    doc(db, "public_profiles", uid)
  );

  return snapshot.exists()
    ? { id: snapshot.id, ...snapshot.data() }
    : null;
}

export async function searchProfiles(searchText, maximum = 30) {
  const search = cleanText(searchText, 30).toLowerCase();

  if (!search) return [];

  const snapshot = await getDocs(
    query(
      collection(db, "public_profiles"),
      orderBy("username"),
      limit(100)
    )
  );

  return snapshot.docs
    .map(item => ({ id: item.id, ...item.data() }))
    .filter(profile =>
      (profile.username || "").toLowerCase().includes(search) ||
      (profile.displayName || "").toLowerCase().includes(search) ||
      (profile.country || "").toLowerCase().includes(search)
    )
    .slice(0, maximum);
}

// ============================================
// POSTS
// ============================================

export async function createPost(user, details = {}) {
  const uid = requireUser(user);

  const post = {
    authorId: uid,
    authorName: cleanText(
      details.authorName || user.displayName || "Glovexa User",
      80
    ),
    authorPhotoURL: cleanText(
      details.authorPhotoURL || user.photoURL,
      2000
    ),
    title: cleanText(details.title, 150),
    text: cleanText(details.text, 5000),
    mediaUrl: cleanText(details.mediaUrl, 3000),
    mediaType: details.mediaType || "text",
    privacy: details.privacy || "public",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  if (!["public", "followers", "private"].includes(post.privacy)) {
    throw new Error("Invalid post privacy.");
  }

  if (!["text", "image", "video", "audio"].includes(post.mediaType)) {
    throw new Error("Invalid media type.");
  }

  return addDoc(collection(db, "posts"), post);
}

export async function editPost(postId, changes = {}) {
  const allowed = {};

  if (changes.title !== undefined) {
    allowed.title = cleanText(changes.title, 150);
  }

  if (changes.text !== undefined) {
    allowed.text = cleanText(changes.text, 5000);
  }

  if (changes.mediaUrl !== undefined) {
    allowed.mediaUrl = cleanText(changes.mediaUrl, 3000);
  }

  if (changes.mediaType !== undefined) {
    allowed.mediaType = changes.mediaType;
  }

  if (changes.privacy !== undefined) {
    if (!["public", "followers", "private"].includes(changes.privacy)) {
      throw new Error("Invalid post privacy.");
    }
    allowed.privacy = changes.privacy;
  }

  allowed.updatedAt = serverTimestamp();

  await updateDoc(doc(db, "posts", postId), allowed);
}

export async function deletePost(postId) {
  await deleteDoc(doc(db, "posts", postId));
}

export async function getPublicPosts(maximum = 30) {
  const snapshot = await getDocs(
    query(
      collection(db, "posts"),
      where("privacy", "==", "public"),
      orderBy("createdAt", "desc"),
      limit(maximum)
    )
  );

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));
}

export async function getUserPosts(uid, maximum = 30) {
  const snapshot = await getDocs(
    query(
      collection(db, "posts"),
      where("authorId", "==", uid),
      orderBy("createdAt", "desc"),
      limit(maximum)
    )
  );

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));
}

// ============================================
// LIKES
// ============================================

export async function likePost(user, postId) {
  const uid = requireUser(user);
  const likeId = `${postId}_${uid}`;

  await setDoc(doc(db, "likes", likeId), {
    postId,
    userId: uid,
    createdAt: serverTimestamp()
  });
}

export async function unlikePost(user, postId) {
  const uid = requireUser(user);

  await deleteDoc(
    doc(db, "likes", `${postId}_${uid}`)
  );
}

export async function hasLikedPost(user, postId) {
  const uid = requireUser(user);

  const snapshot = await getDoc(
    doc(db, "likes", `${postId}_${uid}`)
  );

  return snapshot.exists();
}

export async function getPostLikes(postId) {
  const snapshot = await getDocs(
    query(
      collection(db, "likes"),
      where("postId", "==", postId),
      limit(500)
    )
  );

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));
}

// ============================================
// COMMENTS
// ============================================

export async function addComment(user, postId, text) {
  const uid = requireUser(user);
  const message = cleanText(text, 2000);

  if (!message) {
    throw new Error("Write a comment first.");
  }

  return addDoc(collection(db, "comments"), {
    postId,
    userId: uid,
    userName: cleanText(user.displayName || "Glovexa User", 80),
    userPhotoURL: cleanText(user.photoURL, 2000),
    text: message,
    createdAt: serverTimestamp()
  });
}

export async function getComments(postId, maximum = 100) {
  const snapshot = await getDocs(
    query(
      collection(db, "comments"),
      where("postId", "==", postId),
      orderBy("createdAt", "asc"),
      limit(maximum)
    )
  );

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));
}

// ============================================
// SAVE POSTS
// ============================================

export async function savePost(user, postId) {
  const uid = requireUser(user);

  await setDoc(
    doc(db, "users", uid, "saved_posts", postId),
    {
      postId,
      createdAt: serverTimestamp()
    }
  );
}

export async function unsavePost(user, postId) {
  const uid = requireUser(user);

  await deleteDoc(
    doc(db, "users", uid, "saved_posts", postId)
  );
}

export async function getSavedPosts(user) {
  const uid = requireUser(user);

  const snapshot = await getDocs(
    collection(db, "users", uid, "saved_posts")
  );

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));
}

// ============================================
// FOLLOWING
// ============================================

export async function followUser(user, targetId) {
  const uid = requireUser(user);

  if (uid === targetId) {
    throw new Error("You cannot follow yourself.");
  }

  const followingRef = doc(
    db, "users", uid, "following", targetId
  );

  const followerRef = doc(
    db, "users", targetId, "followers", uid
  );

  await runTransaction(db, async transaction => {
    const existing = await transaction.get(followingRef);

    if (existing.exists()) return;

    const data = {
      userId: uid,
      targetId,
      createdAt: serverTimestamp()
    };

    transaction.set(followingRef, data);
    transaction.set(followerRef, {
      userId: uid,
      createdAt: serverTimestamp()
    });
  });
}

export async function unfollowUser(user, targetId) {
  const uid = requireUser(user);

  await runTransaction(db, async transaction => {
    transaction.delete(
      doc(db, "users", uid, "following", targetId)
    );

    transaction.delete(
      doc(db, "users", targetId, "followers", uid)
    );
  });
}

export async function isFollowing(user, targetId) {
  const uid = requireUser(user);

  const snapshot = await getDoc(
    doc(db, "users", uid, "following", targetId)
  );

  return snapshot.exists();
}

// ============================================
// FREE CREATOR SUBSCRIPTIONS
// ============================================

export async function subscribeToCreator(user, creatorId) {
  const uid = requireUser(user);

  if (uid === creatorId) {
    throw new Error("You cannot subscribe to yourself.");
  }

  await setDoc(
    doc(db, "users", uid, "subscriptions", creatorId),
    {
      creatorId,
      createdAt: serverTimestamp()
    }
  );
}

export async function unsubscribeFromCreator(user, creatorId) {
  const uid = requireUser(user);

  await deleteDoc(
    doc(db, "users", uid, "subscriptions", creatorId)
  );
}

export async function isSubscribed(user, creatorId) {
  const uid = requireUser(user);

  const snapshot = await getDoc(
    doc(db, "users", uid, "subscriptions", creatorId)
  );

  return snapshot.exists();
}

// ============================================
// 24-HOUR STORIES
// ============================================

export async function createStory(user, details = {}) {
  const uid = requireUser(user);

  return addDoc(collection(db, "stories"), {
    userId: uid,
    userName: cleanText(user.displayName || "Glovexa User", 80),
    userPhotoURL: cleanText(user.photoURL, 2000),
    text: cleanText(details.text, 1000),
    mediaUrl: cleanText(details.mediaUrl, 3000),
    mediaType: details.mediaType || "text",
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(
      Date.now() + 24 * 60 * 60 * 1000
    )
  });
}

export async function getActiveStories(maximum = 100) {
  const snapshot = await getDocs(
    query(
      collection(db, "stories"),
      orderBy("createdAt", "desc"),
      limit(maximum)
    )
  );

  const now = Date.now();

  return snapshot.docs
    .map(item => ({ id: item.id, ...item.data() }))
    .filter(story =>
      story.expiresAt?.toMillis?.() > now
    );
}

export async function deleteStory(storyId) {
  await deleteDoc(doc(db, "stories", storyId));
}

// ============================================
// REELS
// ============================================

export async function createReel(user, details = {}) {
  const uid = requireUser(user);

  if (!details.mediaUrl) {
    throw new Error("Upload a video before creating a Reel.");
  }

  return addDoc(collection(db, "reels"), {
    authorId: uid,
    authorName: cleanText(user.displayName || "Glovexa User", 80),
    authorPhotoURL: cleanText(user.photoURL, 2000),
    mediaUrl: cleanText(details.mediaUrl, 3000),
    caption: cleanText(details.caption, 2000),
    createdAt: serverTimestamp()
  });
}

export async function getReels(maximum = 30) {
  const snapshot = await getDocs(
    query(
      collection(db, "reels"),
      orderBy("createdAt", "desc"),
      limit(maximum)
    )
  );

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));
}

// ============================================
// DIRECT AND GROUP MESSAGING
// ============================================

export async function createDirectThread(user, otherUserId) {
  const uid = requireUser(user);

  if (uid === otherUserId) {
    throw new Error("You cannot start a chat with yourself.");
  }

  const members = [uid, otherUserId].sort();
  const threadId = members.join("_");

  const threadRef = doc(db, "threads", threadId);
  const existing = await getDoc(threadRef);

  if (!existing.exists()) {
    await setDoc(threadRef, {
      members,
      type: "direct",
      createdAt: serverTimestamp(),
      lastMessage: ""
    });
  }

  return threadId;
}

export async function createGroupThread(user, memberIds, groupName) {
  const uid = requireUser(user);
  const members = [...new Set([uid, ...memberIds])];

  if (members.length < 3 || members.length > 100) {
    throw new Error("A group must have between 3 and 100 members.");
  }

  const group = await addDoc(collection(db, "threads"), {
    members,
    type: "group",
    groupName: cleanText(groupName, 80),
    createdBy: uid,
    createdAt: serverTimestamp(),
    lastMessage: ""
  });

  return group.id;
}

export async function sendMessage(user, threadId, text, mediaUrl = "") {
  const uid = requireUser(user);
  const message = cleanText(text, 4000);

  if (!message && !mediaUrl) {
    throw new Error("Write a message or attach media.");
  }

  const threadRef = doc(db, "threads", threadId);

  await runTransaction(db, async transaction => {
    const thread = await transaction.get(threadRef);

    if (!thread.exists()) {
      throw new Error("Chat does not exist.");
    }

    if (!thread.data().members?.includes(uid)) {
      throw new Error("You are not a member of this chat.");
    }

    const messageRef = doc(
      collection(db, "threads", threadId, "messages")
    );

    transaction.set(messageRef, {
      senderId: uid,
      text: message,
      mediaUrl: cleanText(mediaUrl, 3000),
      createdAt: serverTimestamp()
    });

    transaction.update(threadRef, {
      lastMessage: message || "Media attachment",
      updatedAt: serverTimestamp()
    });
  });
}

export function listenToMessages(threadId, callback) {
  return onSnapshot(
    query(
      collection(db, "threads", threadId, "messages"),
      orderBy("createdAt", "asc"),
      limit(100)
    ),
    snapshot => {
      callback(
        snapshot.docs.map(item => ({
          id: item.id,
          ...item.data()
        }))
      );
    }
  );
}

// ============================================
// LIVE DATABASE LISTENERS
// ============================================

export function listenToPublicPosts(callback) {
  return onSnapshot(
    query(
      collection(db, "posts"),
      where("privacy", "==", "public"),
      orderBy("createdAt", "desc"),
      limit(30)
    ),
    snapshot => {
      callback(
        snapshot.docs.map(item => ({
          id: item.id,
          ...item.data()
        }))
      );
    }
  );
}

export function listenToProfile(uid, callback) {
  return onSnapshot(
    doc(db, "public_profiles", uid),
    snapshot => {
      callback(
        snapshot.exists()
          ? { id: snapshot.id, ...snapshot.data() }
          : null
      );
    }
  );
}

console.log("Glovexa V4 Firestore module loaded.");
