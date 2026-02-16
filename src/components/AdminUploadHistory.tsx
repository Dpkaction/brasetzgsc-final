import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { multiBlockchainService, BlockchainUpload } from "@/services/multiBlockchainService";
import { Trash2, Download, Star, StarOff, RefreshCw, Upload, AlertTriangle, CheckCircle, Edit } from "lucide-react";

interface AdminUploadHistoryProps {
  onUploadSuccess?: () => void;
}

const AdminUploadHistory = ({ onUploadSuccess }: AdminUploadHistoryProps) => {
  const [uploads, setUploads] = useState<BlockchainUpload[]>([]);
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [reuploading, setReuploading] = useState<string | null>(null);

  // Load upload history
  const loadUploadHistory = async () => {
    try {
      setLoading(true);
      const history = await multiBlockchainService.loadUploadHistory();
      setUploads(history);
    } catch (error) {
      console.error('Failed to load upload history:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUploadHistory();
  }, []);

  // Switch to a specific upload
  const handleSwitchUpload = async (uploadId: string) => {
    try {
      setToggling(uploadId);
      
      // Import the enhanced service to switch uploads
      const { enhancedSupabaseBlockchainService } = await import('@/services/enhancedSupabaseBlockchain');
      
      const success = await enhancedSupabaseBlockchainService.switchToUpload(uploadId);
      
      if (success) {
        await loadUploadHistory(); // Refresh the list
        if (onUploadSuccess) onUploadSuccess();
        
        toast({
          title: "Switch Successful",
          description: "Switched to different blockchain file",
        });
      }
    } catch (error) {
      console.error('Failed to switch upload:', error);
    } finally {
      setToggling(null);
    }
  };

  // Toggle active status of an upload
  const handleToggleUpload = async (uploadId: string) => {
    try {
      setToggling(uploadId);
      const success = await multiBlockchainService.toggleUploadActive(uploadId);
      if (success) {
        await loadUploadHistory(); // Refresh the list
        if (onUploadSuccess) onUploadSuccess();
      }
    } catch (error) {
      console.error('Failed to toggle upload:', error);
    } finally {
      setToggling(null);
    }
  };

  // Re-upload an existing file with simple validation
  const handleReuploadFile = async (uploadId: string, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setReuploading(uploadId);

      if (file.size > 50 * 1024 * 1024) { // 50MB limit
        throw new Error("File too large. Maximum size is 50MB.");
      }

      if (!file.name.endsWith('.json') && !file.name.endsWith('.blockchain')) {
        throw new Error("Invalid file type. Please select a .json or .blockchain file.");
      }

      const text = await file.text();
      let blockchainData;
      try {
        blockchainData = JSON.parse(text);
      } catch (parseError) {
        throw new Error("Invalid JSON format. Please check your file.");
      }

      // Simple validation - just check if it's an object
      if (!blockchainData || typeof blockchainData !== 'object') {
        throw new Error("Invalid blockchain data: must be a JSON object");
      }

      // Get the original upload to preserve its name
      const originalUpload = uploads.find(u => u.id === uploadId);
      const uploadName = originalUpload ? originalUpload.upload_name : file.name;

      const success = await multiBlockchainService.uploadBlockchain(
        blockchainData, 
        uploadName
      );

      if (success) {
        // Delete the old upload after successful re-upload
        await multiBlockchainService.deleteUpload(uploadId);
        
        await loadUploadHistory(); // Refresh the list
        if (onUploadSuccess) onUploadSuccess();
      }

      event.target.value = '';
    } catch (error) {
      console.error("Re-upload error:", error);
      event.target.value = '';
    } finally {
      setReuploading(null);
    }
  };
  // Delete an upload with enhanced confirmation
  const handleDeleteUpload = async (uploadId: string) => {
    try {
      setDeleting(uploadId);
      
      // Get upload details for confirmation
      const upload = uploads.find(u => u.id === uploadId);
      if (!upload) {
        throw new Error("Upload not found");
      }

      // Show detailed confirmation
      const confirmMessage = `Are you sure you want to delete "${upload.upload_name}"?\n\n` +
        `This will permanently delete:\n` +
        `• ${upload.file_size ? formatFileSize(upload.file_size) : 'Unknown size'} file\n` +
        `• ${upload.blockchain_data?.chain?.length || 0} blockchain blocks\n` +
        `• All associated data and metadata\n\n` +
        `This action cannot be undone.`;

      const confirmed = confirm(confirmMessage);
      if (!confirmed) {
        setDeleting(null);
        return;
      }

      const success = await multiBlockchainService.deleteUpload(uploadId);
      if (success) {
        await loadUploadHistory(); // Refresh the list
        if (onUploadSuccess) onUploadSuccess();
        
        // Show success message
        const toast = (await import("@/hooks/use-toast")).toast;
        toast({
          title: "Upload Deleted",
          description: `"${upload.upload_name}" has been permanently deleted.`,
        });
      } else {
        throw new Error("Delete operation failed");
      }
    } catch (error) {
      console.error('Failed to delete upload:', error);
      const toast = (await import("@/hooks/use-toast")).toast;
      toast({
        title: "Delete Failed",
        description: error instanceof Error ? error.message : "Failed to delete upload. Please try again.",
        variant: "destructive",
      });
    } finally {
      setDeleting(null);
    }
  };

  // Handle file upload with simple validation
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      console.log('No file selected');
      return;
    }

    console.log('📁 File selected for upload:', file.name);
    console.log('File size:', file.size);
    console.log('File type:', file.type);

    try {
      if (file.size > 50 * 1024 * 1024) { // 50MB limit
        throw new Error("File too large. Maximum size is 50MB.");
      }

      if (!file.name.endsWith('.json') && !file.name.endsWith('.blockchain')) {
        throw new Error("Invalid file type. Please select a .json or .blockchain file.");
      }

      console.log('📖 Reading file content...');
      const text = await file.text();
      console.log('File content length:', text.length);
      
      let blockchainData;
      try {
        blockchainData = JSON.parse(text);
        console.log('✅ JSON parsed successfully');
        console.log('Data keys:', Object.keys(blockchainData));
      } catch (parseError) {
        console.error('JSON parse error:', parseError);
        throw new Error("Invalid JSON format. Please check your file.");
      }

      // Simple validation - just check if it's an object
      if (!blockchainData || typeof blockchainData !== 'object') {
        console.error('Invalid blockchain data:', blockchainData);
        throw new Error("Invalid blockchain data: must be a JSON object");
      }

      console.log('🚀 Calling multiBlockchainService.uploadBlockchain...');
      const success = await multiBlockchainService.uploadBlockchain(
        blockchainData, 
        file.name
      );

      console.log('Upload result:', success);

      if (success) {
        await loadUploadHistory(); // Refresh the list
        if (onUploadSuccess) onUploadSuccess();
      }

      event.target.value = '';
    } catch (error) {
      console.error("File upload error:", error);
      event.target.value = '';
    }
  };

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle className="text-lg font-semibold">Blockchain Upload History</CardTitle>
        <div className="flex items-center gap-2">
          {/* Upload New File */}
          <div className="relative">
            <input
              type="file"
              accept=".json,.blockchain"
              onChange={handleFileUpload}
              className="hidden"
              id="blockchain-file-upload"
            />
            <Button
              onClick={() => document.getElementById('blockchain-file-upload')?.click()}
              size="sm"
              className="bg-blue-600 hover:bg-blue-700"
            >
              <Upload className="w-4 h-4 mr-2" />
              Upload New
            </Button>
          </div>
          
          {/* Refresh */}
          <Button
            onClick={loadUploadHistory}
            size="sm"
            variant="outline"
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </CardHeader>
      
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
            <span className="ml-2 text-muted-foreground">Loading upload history...</span>
          </div>
        ) : uploads.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Upload className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No blockchain uploads found</p>
            <p className="text-sm">Upload your first blockchain file to get started</p>
          </div>
        ) : (
          <ScrollArea className="h-[400px] rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Status</TableHead>
                  <TableHead>Validation</TableHead>
                  <TableHead>File Name</TableHead>
                  <TableHead>Size</TableHead>
                  <TableHead>Hash</TableHead>
                  <TableHead>Uploaded</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {uploads.map((upload) => {
                  // Check validation status (simple check for demonstration)
                  const hasValidationErrors = !upload.blockchain_data?.chain || 
                    !Array.isArray(upload.blockchain_data.chain) || 
                    upload.blockchain_data.chain.length === 0;

                  return (
                    <TableRow key={upload.id}>
                      <TableCell>
                        <Badge variant={upload.is_active ? "default" : "secondary"}>
                          {upload.is_active ? (
                            <>
                              <Star className="w-3 h-3 mr-1" />
                              Active
                            </>
                          ) : (
                            "Inactive"
                          )}
                        </Badge>
                      </TableCell>
                      
                      <TableCell>
                        {hasValidationErrors ? (
                          <Badge variant="destructive" className="text-xs">
                            <AlertTriangle className="w-3 h-3 mr-1" />
                            Invalid
                          </Badge>
                        ) : (
                          <Badge variant="default" className="text-xs bg-green-100 text-green-800">
                            <CheckCircle className="w-3 h-3 mr-1" />
                            Valid
                          </Badge>
                        )}
                      </TableCell>
                      
                      <TableCell className="font-medium max-w-[200px] truncate" title={upload.upload_name}>
                        {upload.upload_name}
                      </TableCell>
                      
                      <TableCell>
                        {formatFileSize(upload.file_size)}
                      </TableCell>
                      
                      <TableCell className="font-mono text-xs max-w-[100px] truncate" title={upload.file_hash}>
                        {upload.file_hash.substring(0, 8)}...
                      </TableCell>
                      
                      <TableCell>
                        {formatDate(upload.upload_timestamp)}
                      </TableCell>
                    
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {/* Re-upload Button */}
                        <div className="relative">
                          <input
                            type="file"
                            accept=".json,.blockchain"
                            onChange={(e) => handleReuploadFile(upload.id, e)}
                            className="hidden"
                            id={`reupload-${upload.id}`}
                          />
                          <Button
                            onClick={() => document.getElementById(`reupload-${upload.id}`)?.click()}
                            size="sm"
                            variant="outline"
                            disabled={reuploading === upload.id}
                            className="h-8 px-2 text-blue-500 hover:text-blue-600"
                            title="Re-upload file"
                          >
                            {reuploading === upload.id ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Edit className="w-3 h-3" />
                            )}
                          </Button>
                        </div>

                        {/* Switch to Active Button */}
                        {!upload.is_active && (
                          <Button
                            onClick={() => handleSwitchUpload(upload.id)}
                            size="sm"
                            variant="outline"
                            disabled={toggling === upload.id}
                            className="h-8 px-2 text-green-500 hover:text-green-600 hover:bg-green-50"
                            title="Switch to this blockchain file"
                          >
                            {toggling === upload.id ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Star className="w-3 h-3" />
                            )}
                          </Button>
                        )}
                        
                        {/* Toggle Active/Inactive Button */}
                        <Button
                          onClick={() => handleToggleUpload(upload.id)}
                          size="sm"
                          variant="outline"
                          disabled={toggling === upload.id}
                          className={`h-8 px-2 ${
                            upload.is_active 
                              ? 'bg-green-100 text-green-700 hover:bg-green-200' 
                              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          }`}
                        >
                          {toggling === upload.id ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : upload.is_active ? (
                            <>
                              <Star className="w-3 h-3 mr-1" />
                              Active
                            </>
                          ) : (
                            <>
                              <StarOff className="w-3 h-3 mr-1" />
                              Inactive
                            </>
                          )}
                        </Button>
                        
                        {/* Delete Button */}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={deleting === upload.id}
                              className="h-8 px-2 text-red-500 hover:text-red-600 hover:bg-red-50"
                              title="Delete this blockchain file permanently"
                            >
                              {deleting === upload.id ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="max-w-md">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-red-600">Delete Upload Permanently</AlertDialogTitle>
                              <AlertDialogDescription className="text-left">
                                Are you sure you want to delete "{upload.upload_name}"?
                                
                                <div className="mt-3 p-3 bg-red-50 rounded-md border border-red-200">
                                  <p className="text-sm font-medium text-red-800 mb-2">This will permanently delete:</p>
                                  <ul className="text-sm text-red-700 space-y-1">
                                    <li>• {upload.file_size ? formatFileSize(upload.file_size) : 'Unknown size'} file</li>
                                    <li>• {upload.blockchain_data?.chain?.length || 0} blockchain blocks</li>
                                    <li>• All wallet balances and transactions</li>
                                    <li>• All associated data and metadata</li>
                                  </ul>
                                </div>
                                
                                <p className="mt-3 text-sm font-medium text-red-600">
                                  ⚠️ This action cannot be undone.
                                </p>
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleDeleteUpload(upload.id)}
                                className="bg-red-600 hover:bg-red-700"
                              >
                                Delete Permanently
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </ScrollArea>
        )}
        
        {/* Summary Stats */}
        {uploads.length > 0 && (
          <div className="mt-4 pt-4 border-t">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>Total uploads: {uploads.length}</span>
              <span>
                Active: {uploads.filter(u => u.is_active).length} | 
                Inactive: {uploads.filter(u => !u.is_active).length}
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

// Utility functions
const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default AdminUploadHistory;
