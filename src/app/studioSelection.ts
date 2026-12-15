import { createContext } from "react";
import type { GraphComponentSelection } from "./types";

export interface StudioSelection {
  focusRow?: number;
  selectMark: (selection: GraphComponentSelection, extend: boolean) => void;
  selectedKeys: string[];
}

export const StudioContext = createContext<StudioSelection>({
  selectMark: () => {}, selectedKeys: [],
});
