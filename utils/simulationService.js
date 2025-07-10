import { ref, update } from "firebase/database";
import { db } from "@/lib/firebase"; // adjust path if needed

export async function togglePause(simId, isPaused) {
  const simRef = ref(db, `simulations/${simId}`);
  await update(simRef, { isPaused });
}
