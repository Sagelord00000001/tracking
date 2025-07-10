"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AuthPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  const handleLogin = async () => {
    const correctPassword = process.env.NEXT_PUBLIC_AUTH_SECRET;

    if (password === correctPassword) {
      document.cookie = `auth_token=${password}; path=/`;
      router.push("/");
    } else {
      setError("Incorrect password.");
    }
  };

  return (
    <div className="h-screen flex items-center justify-center bg-[#0f172a] text-white">
      <div className="p-8 bg-[#1e293b] rounded-lg shadow-md w-full max-w-md">
        <h1 className="text-2xl font-bold mb-4">🔐 Enter Password</h1>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter admin password"
          className="w-full px-4 py-2 mb-4 bg-gray-800 border border-gray-600 rounded-md"
        />
        {error && <p className="text-red-500 mb-2">{error}</p>}
        <button
          onClick={handleLogin}
          className="w-full bg-blue-600 hover:bg-blue-700 py-2 rounded-md"
        >
          Unlock
        </button>
      </div>
    </div>
  );
}
