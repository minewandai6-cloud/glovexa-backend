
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
// GLOVEXA V5 — DATABASE FUNCTIONS
// ============================================

function requireUser(user) {
  if (!user?.uid) throw new Error("Please sign in first.");
  return user.uid;
}

function cleanText(value, maximum = 5000) {
  return String(value ?? "").trim().slice(0, maximum);
}

function validPrivacy(value) {
  return ["public", "followers", "private"].includes(value);
}

function validMediaType(value) {
  return ["text", "image", "video", "audio"].includes(value);
}

function profileDefaults(user, details = {}) {
  return {
    uid: requireUser(user),
    displayName: cleanText(
      details.displayName || user.displayName || "Glovexa User", 80
    ),
    username: cleanText(
      details.username || user.email?.split("@")[0] || user.uid.slice(0, 12),
      30
    ),
    photoURL: cleanText(details.photoURL ?? user.photoURL, 2000),
    coverURL: cleanText(details.coverURL, 2000),
    bio: cleanText(details.bio, 300),
    country: cleanText(details.country, 80),
    website: cleanText(details.website, 300),
    updatedAt: serverTimestamp()
  };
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
        user.displayName || "Glovexa User", 80
      ),
      email: user.email || "",
      phoneNumber: user.phoneNumber || "",
      photoURL: user.photoURL || "",
      createdAt: serverTimestamp()
    });
  }

  const publicRef = doc(db, "public_profiles", uid);
  const publicSnapshot = await getDoc(publicRef);

  if (!publicSnapshot.exists()) {
    await setDoc(publicRef, profileDefaults(user, extra));
  }

  return uid;
}

export async function updatePublicProfile(user, details = {}) {
  const uid = requireUser(user);
  const profileRef = doc(db, "public_profiles", uid);
  const existing = await getDoc(profileRef);

  const old = existing.exists() ? existing.data() : {};

  const profile = {
    uid,
    displayName: cleanText(
      details.displayName ?? old.displayName ??
      user.displayName ?? "Glovexa User", 80
    ),
    username: cleanText(
      details.username ?? old.username ??
      user.email?.split("@")[0] ?? uid.slice(0, 12), 30
    ),
    photoURL: cleanText(
      details.photoURL ?? old.photoURL ?? user.photoURL ?? "", 2000
    ),
    coverURL: cleanText(details.coverURL ?? old.coverURL ?? "", 2000),
    bio: cleanText(details.bio ?? old.bio ?? "", 300),
    country: cleanText(details.country ?? old.country ?? "", 80),
    website: cleanText(details.website ?? old.website ?? "", 300),
    updatedAt: serverTimestamp()
  };

  await setDoc(profileRef, profile, { merge: true });
  return profile;
}

export async function getPublicProfile(uid) {
  const snapshot = await getDoc(doc(db, "public_profiles", uid));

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
      details.authorName || user.displayName || "Glovexa User", 80
    ),
    authorPhotoURL: cleanText(
      details.authorPhotoURL || user.photoURL, 2000
    ),
    title: cleanText(details.title, 150),
    text: cleanText(details.text, 5000),
    mediaUrl: cleanText(details.mediaUrl, 3000),
    mediaType: details.mediaType || "text",
    privacy: details.privacy || "public",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  if (!validPrivacy(post.privacy)) {
    throw new Error("Invalid post privacy.");
  }

  if (!validMediaType(post.mediaType)) {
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
    if (!validMediaType(changes.mediaType)) {
      throw new Error("Invalid media type.");
    }

    allowed.mediaType = changes.mediaType;
  }

  if (changes.privacy !== undefined) {
    if (!validPrivacy(changes.privacy)) {
      throw new Error("Invalid privacy.");
    }

    allowed.privacy = changes.privacy;
  }

  if (Object.keys(allowed).length === 0) return;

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
  const postSnapshot = await getDoc(doc(db, "posts", postId));

  if (!postSnapshot.exists()) {
    throw new Error("Post not found.");
  }

  const likeRef = doc(db, "likes", `${postId}_${uid}`);

  await setDoc(likeRef, {
    postId,
    userId: uid,
    createdAt: serverTimestamp()
  });
}

export async function unlikePost(user, postId) {
  const uid = requireUser(user);

  await deleteDoc(doc(db, "likes", `${postId}_${uid}`));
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

  const postSnapshot = await getDoc(doc(db, "posts", postId));

  if (!postSnapshot.exists()) {
    throw new Error("Post not found.");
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
// FOLLOWING AND FOLLOWERS
// ============================================

export async function followUser(user, targetId) {
  const uid = requireUser(user);

  if (!targetId || uid === targetId) {
    throw new Error("Invalid follow target.");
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

    transaction.set(followingRef, {
      userId: uid,
      targetId,
      createdAt: serverTimestamp()
    });

    transaction.set(followerRef, {
      userId: uid,
      createdAt: serverTimestamp()
    });
  });
}

export async function unfollowUser(user, targetId) {
  const uid = requireUser(user);

  if (!targetId || uid === targetId) {
    throw new Error("Invalid follow target.");
  }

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

  if (!creatorId || uid === creatorId) {
    throw new Error("Invalid creator.");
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
// STORIES
// ============================================

export async function createStory(user, details = {}) {
  const uid = requireUser(user);
  const mediaType = details.mediaType || "text";

  if (!validMediaType(mediaType)) {
    throw new Error("Invalid story media type.");
  }

  return addDoc(collection(db, "stories"), {
    userId: uid,
    userName: cleanText(user.displayName || "Glovexa User", 80),
    userPhotoURL: cleanText(user.photoURL, 2000),
    text: cleanText(details.text, 1000),
    mediaUrl: cleanText(details.mediaUrl, 3000),
    mediaType,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 86400000)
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
    .filter(story => story.expiresAt?.toMillis?.() > now);
}

export async function deleteStory(storyId) {
  await deleteDoc(doc(db, "stories", storyId));
}

// ============================================
// REELS
// ============================================

export async function createReel(user, details = {}) {
  const uid = requireUser(user);
  const mediaUrl = cleanText(details.mediaUrl, 3000);

  if (!mediaUrl) {
    throw new Error("Upload a video before creating a Reel.");
  }

  return addDoc(collection(db, "reels"), {
    authorId: uid,
    authorName: cleanText(user.displayName || "Glovexa User", 80),
    authorPhotoURL: cleanText(user.photoURL, 2000),
    mediaUrl,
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

export async function deleteReel(reelId) {
  await deleteDoc(doc(db, "reels", reelId));
}

// ============================================
// DIRECT AND GROUP MESSAGING
// ============================================

export async function createDirectThread(user, otherUserId) {
  const uid = requireUser(user);

  if (!otherUserId || uid === otherUserId) {
    throw new Error("Invalid chat recipient.");
  }

  const members = [uid, otherUserId].sort();

  const threadId = members.join("_");
  const threadRef = doc(db, "threads", threadId);

  // Both users must follow each other.
  const myFollowing = await getDoc(
    doc(db, "users", uid, "following", otherUserId)
  );

  const theirFollowing = await getDoc(
    doc(db, "users", otherUserId, "following", uid)
  );

  if (!myFollowing.exists() || !theirFollowing.exists()) {
    throw new Error(
      "Both users must follow each other before starting a private chat."
    );
  }

  const existing = await getDoc(threadRef);

  if (existing.exists()) {
    const data = existing.data();

    if (
      data.type !== "direct" ||
      !Array.isArray(data.members) ||
      !members.every(member => data.members.includes(member))
    ) {
      throw new Error("This conversation cannot be accessed.");
    }

    return threadId;
  }

  await setDoc(threadRef, {
    members,
    type: "direct",
    createdAt: serverTimestamp(),
    lastMessage: ""
  });

  return threadId;
}

export async function createGroupThread(user, memberIds, groupName) {
  const uid = requireUser(user);

  const members = [
    ...new Set([uid, ...(memberIds || [])])
  ];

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
  const media = cleanText(mediaUrl, 3000);

  if (!message && !media) {
    throw new Error("Write a message or attach media.");
  }

  const threadRef = doc(db, "threads", threadId);

  await runTransaction(db, async transaction => {
    const thread = await transaction.get(threadRef);

    if (!thread.exists()) {
      throw new Error("Chat does not exist.");
    }

    const data = thread.data();

    if (!data.members?.includes(uid)) {
      throw new Error("You are not a member of this chat.");
    }

    if (
      data.type === "direct" &&
      data.members.length === 2
    ) {
      const firstFollowing = await transaction.get(
        doc(db, "users", data.members[0], "following", data.members[1])
      );

      const secondFollowing = await transaction.get(
        doc(db, "users", data.members[1], "following", data.members[0])
      );

      if (!firstFollowing.exists() || !secondFollowing.exists()) {
        throw new Error("Mutual following is required for private chat.");
      }
    }

    const messageRef = doc(
      collection(db, "threads", threadId, "messages")
    );

    transaction.set(messageRef, {
      senderId: uid,
      text: message,
      mediaUrl: media,
      createdAt: serverTimestamp()
    });

    transaction.update(threadRef, {
      lastMessage: message || "Media attachment",
      updatedAt: serverTimestamp()
    });
  });
}

export function listenToMessages(threadId, callback, onError) {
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
    },
    error => {
      if (onError) onError(error);
      else console.error("Glovexa chat listener error:", error);
    }
  );
}

// ============================================
// LIVE DATABASE LISTENERS
// ============================================

export function listenToPublicPosts(callback, onError) {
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
    },
    error => {
      if (onError) onError(error);
      else console.error("Glovexa feed listener error:", error);
    }
  );
}

export function listenToProfile(uid, callback, onError) {
  return onSnapshot(
    doc(db, "public_profiles", uid),
    snapshot => {
      callback(
        snapshot.exists()
          ? { id: snapshot.id, ...snapshot.data() }
          : null
      );
    },
    error => {
      if (onError) onError(error);
      else console.error("Glovexa profile listener error:", error);
    }
  );
}

// ============================================
// GLOVEXA V5 COMPLETE
// ============================================

console.log("Glovexa V5 Firestore module loaded.");
console.log("Glovexa: Connect with the whole world.");
