import TreeIterator from "../util/TreeIterator";
import { DirectoryTree } from "directory-tree";
import directoryTree from "directory-tree";
import { FileBlacklist } from "./FileBlacklist";
import path from "path";

const unreferencedFiles: Set<string> = new Set();
const unreferencedFolders: Set<string> = new Set();

export const FileTracker = {

    registerOutputFiles: function (filepath: string) {
        for (const [, file] of TreeIterator<DirectoryTree>(directoryTree(filepath, { attributes: ['type'] }), (parent: directoryTree.DirectoryTree<Record<string, string>>) => {
            if (!FileBlacklist.isDirectoryTreeBlacklisted(parent)) {
                return parent.children
            }
        })) {
            if (FileBlacklist.isDirectoryTreeBlacklisted(file)) continue
            if (file.type === "directory") {
                unreferencedFolders.add(file.path)
            } else {
                unreferencedFiles.add(file.path)
            }
        }
    },

    markUsedFile: function (filepath: string) {
        unreferencedFiles.delete(filepath)
    },

    markUsedFolders: function (filepath: string) {
        unreferencedFolders.delete(filepath);
        let directory = filepath;
        do {
            directory = path.dirname(directory)
            unreferencedFolders.delete(directory)
        } while (directory !== path.dirname(directory));
    },

    getUnreferencedFiles: function (): SetIterator<string> {
        return unreferencedFiles.keys()
    },

    getUnreferencedFolders: function (): SetIterator<string> {
        return unreferencedFolders.keys()
    }

}