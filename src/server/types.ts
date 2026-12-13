type ExplorerFolder = {
  id: string;
  name: string;
  sheetIds: number[];
  color?: string | null;
};
type ExplorerSheet = {
  id: number;
  name: string;
  hidden: boolean;
  color: string | null;
  protected: boolean;
};
type ExplorerState = {
  folders: ExplorerFolder[];
  sheets: ExplorerSheet[];
  unassignedSheetIds: number[];
  unassignedIndex: number;
  activeSheetId: number;
};
