import { useState, useEffect } from 'react';
import AdminLayout from '../../components/admin/AdminLayout';
import { supabase } from '../../lib/supabase';
import toast from 'react-hot-toast';

export default function AdminMedia() {
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [currentFolder, setCurrentFolder] = useState('general'); // products, banners, wholesale, customization, general

  const folders = ['general', 'products', 'banners', 'wholesale', 'customization'];

  const fetchImages = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.storage.from('media').list(currentFolder, {
        limit: 100,
        offset: 0,
        sortBy: { column: 'name', order: 'asc' },
      });
      if (error) throw error;
      
      const urls = data.filter(item => item.name !== '.emptyFolderPlaceholder').map(item => {
        const fullPath = `${currentFolder}/${item.name}`;
        const { data: urlData } = supabase.storage.from('media').getPublicUrl(fullPath);
        return { name: item.name, url: urlData.publicUrl, fullPath };
      });
      
      setImages(urls);
    } catch (error) {
      toast.error('Failed to load images');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchImages();
  }, [currentFolder]);

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const fileName = `${currentFolder}/${Date.now()}_img.${ext}`;
      const { error } = await supabase.storage.from('media').upload(fileName, file);
      if (error) throw error;
      
      toast.success('Image uploaded');
      fetchImages();
    } catch (error) {
      toast.error('Error uploading image');
    } finally {
      setUploading(false);
    }
  };

  const deleteImage = async (fullPath) => {
    if (confirm('Are you sure you want to delete this image? It will break anywhere it is currently used.')) {
      try {
        const { error } = await supabase.storage.from('media').remove([fullPath]);
        if (error) throw error;
        toast.success('Image deleted');
        fetchImages();
      } catch (error) {
        toast.error('Error deleting image');
      }
    }
  };

  const copyUrl = (url) => {
    navigator.clipboard.writeText(url);
    toast.success('URL copied to clipboard');
  };

  return (
    <AdminLayout>
      <div className="p-8">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-3xl font-heading font-bold">Media Library</h1>
          <div className="relative">
            <input 
              type="file" 
              accept="image/*" 
              onChange={handleUpload}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              disabled={uploading}
            />
            <button className="px-6 py-2 bg-neon text-black font-bold rounded-lg hover:bg-[#b0933c]">
              {uploading ? 'Uploading...' : '+ Upload Image'}
            </button>
          </div>
        </div>

        {/* Folders */}
        <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
          {folders.map(folder => (
            <button
              key={folder}
              onClick={() => setCurrentFolder(folder)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap capitalize ${currentFolder === folder ? 'bg-white text-black' : 'bg-white/5 text-white/60 hover:bg-white/10'}`}
            >
              {folder}
            </button>
          ))}
        </div>

        {/* Gallery */}
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {[...Array(10)].map((_, i) => <div key={i} className="aspect-square bg-white/5 rounded-xl animate-pulse" />)}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {images.map((img) => (
              <div key={img.fullPath} className="group relative aspect-square glass rounded-xl border border-white/5 overflow-hidden flex items-center justify-center bg-black/50">
                <img src={img.url} alt={img.name} className="w-full h-full object-contain" />
                
                {/* Overlay */}
                <div className="absolute inset-0 bg-black/80 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-4">
                  <p className="text-[10px] text-white/60 text-center break-all line-clamp-2 mb-2">{img.name}</p>
                  <button onClick={() => copyUrl(img.url)} className="w-full py-1.5 bg-white/10 hover:bg-white/20 rounded text-xs">Copy URL</button>
                  <button onClick={() => deleteImage(img.fullPath)} className="w-full py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded text-xs">Delete</button>
                </div>
              </div>
            ))}
            {images.length === 0 && (
              <div className="col-span-full py-20 text-center text-white/40 glass rounded-xl border border-white/5">
                No images found in the "{currentFolder}" folder.
              </div>
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

AdminMedia.isAdminPage = true;
