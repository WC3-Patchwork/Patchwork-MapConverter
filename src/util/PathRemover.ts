import { rm, rmdir } from 'fs/promises'
import { LoggerFactory } from '../logging/LoggerFactory'
import { AsyncTaskContextWrapper } from '../logging/AsyncTaskContextWrapper'
import TreeIterator from "../util/TreeIterator";
import { DirectoryTree } from "directory-tree";
import directoryTree from "directory-tree";
import path from "path";
import { FileBlacklist } from '../enhancements';


const log = LoggerFactory.createLogger('PathRemover')


const unreferencedFiles: Set<string> = new Set();
const unreferencedFolders: Set<string> = new Set();

function TrackOutputFiles(filepath: string) {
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
}

function MarkUsedFile(filepath: string) {
    unreferencedFiles.delete(filepath)
}

function MarkUsedFolders(filepath: string) {
    unreferencedFolders.delete(filepath);
    let directory = filepath;
    do {
        directory = path.dirname(directory)
        unreferencedFolders.delete(directory)
    } while (directory !== path.dirname(directory));
}

async function DeleteFile(filepath: string): Promise<void> {
    await AsyncTaskContextWrapper(async () => {
        try {
            log.info(`Deleting file ${filepath}`);
            await rm(filepath)
        } catch (e) {
            log.error(`Failed deleting file ${filepath}`, e)
        }
    })
}

async function DeleteFolder(filepath: string): Promise<void> {
    await AsyncTaskContextWrapper(async () => {
        try {
            log.info(`Deleting folder ${filepath}`);
            await rmdir(filepath)
        } catch (e) {
            log.error(`Failed deleting folder ${filepath}`, e)
        }
    })
}

async function DeleteFilesAndFolders(): Promise<void> {
    const rmPromises = [];
    for (const unreferencedFile of unreferencedFiles) {
        rmPromises.push(DeleteFile(unreferencedFile))
    }
    return Promise.all(rmPromises).then(async () => {
        for (const unreferencedFolder of [...unreferencedFolders].sort((a, b) => b.length - a.length)) {
            await DeleteFolder(unreferencedFolder)
        }
    });
}

export { DeleteFile, DeleteFolder, DeleteFilesAndFolders, TrackOutputFiles, MarkUsedFile, MarkUsedFolders }