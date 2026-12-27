// For tests: a note, as its text or its lines, read into the index the helpers in core take.
import { NoteIndex } from "../src/core/noteIndex.ts";

export const readNote = (note: string | readonly string[]): NoteIndex => new NoteIndex(typeof note === "string" ? note.split("\n") : note);
