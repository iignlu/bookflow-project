import React, { useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { getAttachmentUrl } from '../services/api';
import { getErrorMessage } from '../lib/errors';

interface AttachmentButtonProps {
    path: string;
    className?: string;
}

/** Opens a private attachment through a short-lived signed URL. */
const AttachmentButton: React.FC<AttachmentButtonProps> = ({ path, className = '' }) => {
    const [opening, setOpening] = useState(false);

    const handleOpen = async () => {
        // Open the tab during the click: mobile browsers block it after an await.
        const tab = window.open('', '_blank');
        if (tab) tab.opener = null;

        setOpening(true);
        try {
            const url = await getAttachmentUrl(path);
            if (tab) {
                tab.location.replace(url);
            } else {
                window.location.assign(url);
            }
        } catch (error) {
            tab?.close();
            toast.error(getErrorMessage(error, 'Failed to open attachment'));
        } finally {
            setOpening(false);
        }
    };

    return (
        <button
            type="button"
            onClick={handleOpen}
            disabled={opening}
            className={`inline-flex items-center gap-2 text-sm text-primary-400 hover:text-primary-300 disabled:opacity-60 ${className}`}
        >
            {opening ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
            View Attachment
        </button>
    );
};

export default AttachmentButton;
