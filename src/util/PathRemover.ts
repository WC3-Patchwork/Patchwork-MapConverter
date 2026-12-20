import { rm, rmdir } from 'fs/promises'
import { LoggerFactory } from '../logging/LoggerFactory'
import { AsyncTaskContextWrapper } from '../logging/AsyncTaskContextWrapper'

const log = LoggerFactory.createLogger('PathRemover')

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

async function DeleteFilesAndFolders(files: SetIterator<string>, folders: SetIterator<string>): Promise<void[]> {
    const rmPromises = [];
    for (const unreferencedFile of files) {
        rmPromises.push(DeleteFile(unreferencedFile))
    }
    return Promise.all(rmPromises).then(() => {
        const rmdirPromises = [];
        for (const unreferencedFolder of folders) {
            rmdirPromises.push(DeleteFolder(unreferencedFolder))
        }
        return Promise.all(rmdirPromises);
    });
}

export { DeleteFile, DeleteFolder, DeleteFilesAndFolders }