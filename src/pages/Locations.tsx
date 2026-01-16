import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Plus, MapPin, Trash2 } from 'lucide-react';
import type { OfficeLocation } from '@/types/database';

const LocationsPage = () => {
  const { toast } = useToast();
  const [locations, setLocations] = useState<OfficeLocation[]>([]);
  const [geofencingEnabled, setGeofencingEnabled] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state
  const [locationName, setLocationName] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radius, setRadius] = useState('100');

  const fetchData = async () => {
    try {
      // Fetch locations
      const { data: locationsData } = await supabase
        .from('office_locations')
        .select('*')
        .order('created_at', { ascending: false });

      setLocations((locationsData as OfficeLocation[]) || []);

      // Fetch geofencing setting
      const { data: settingData } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'geofencing_enabled')
        .single();

      if (settingData) {
        setGeofencingEnabled(settingData.value === true || settingData.value === 'true');
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleToggleGeofencing = async (enabled: boolean) => {
    try {
      const { error } = await supabase
        .from('app_settings')
        .update({ value: enabled })
        .eq('key', 'geofencing_enabled');

      if (error) throw error;

      setGeofencingEnabled(enabled);
      toast({
        title: 'Setting Updated',
        description: `Geofencing has been ${enabled ? 'enabled' : 'disabled'}.`,
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update setting.',
        variant: 'destructive',
      });
    }
  };

  const handleAddLocation = async () => {
    if (!locationName.trim() || !latitude || !longitude) {
      toast({
        title: 'Validation Error',
        description: 'Please fill in all required fields.',
        variant: 'destructive',
      });
      return;
    }

    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);
    const rad = parseInt(radius) || 100;

    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      toast({
        title: 'Validation Error',
        description: 'Please enter valid coordinates.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.from('office_locations').insert({
        name: locationName.trim(),
        latitude: lat,
        longitude: lng,
        radius_meters: rad,
      });

      if (error) throw error;

      toast({
        title: 'Location Added',
        description: 'The office location has been added.',
      });

      setLocationName('');
      setLatitude('');
      setLongitude('');
      setRadius('100');
      setIsDialogOpen(false);
      fetchData();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to add location.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteLocation = async (locationId: string) => {
    try {
      const { error } = await supabase
        .from('office_locations')
        .delete()
        .eq('id', locationId);

      if (error) throw error;

      toast({
        title: 'Location Deleted',
        description: 'The office location has been removed.',
      });

      fetchData();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete location.',
        variant: 'destructive',
      });
    }
  };

  const getCurrentLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLatitude(position.coords.latitude.toFixed(6));
          setLongitude(position.coords.longitude.toFixed(6));
          toast({
            title: 'Location Captured',
            description: 'Your current location has been filled in.',
          });
        },
        (error) => {
          toast({
            title: 'Location Error',
            description: 'Unable to get your current location.',
            variant: 'destructive',
          });
        }
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Office Locations</h1>
          <p className="text-muted-foreground">Configure geofencing for attendance check-ins</p>
        </div>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Add Location
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Office Location</DialogTitle>
              <DialogDescription>
                Add a new office location for geofencing validation.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="name">Location Name</Label>
                <Input
                  id="name"
                  placeholder="e.g., Main Office"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="latitude">Latitude</Label>
                  <Input
                    id="latitude"
                    type="number"
                    step="any"
                    placeholder="e.g., 40.7128"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="longitude">Longitude</Label>
                  <Input
                    id="longitude"
                    type="number"
                    step="any"
                    placeholder="e.g., -74.0060"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                  />
                </div>
              </div>
              <Button type="button" variant="outline" onClick={getCurrentLocation} className="w-full">
                <MapPin className="h-4 w-4 mr-2" />
                Use Current Location
              </Button>
              <div className="space-y-2">
                <Label htmlFor="radius">Radius (meters)</Label>
                <Input
                  id="radius"
                  type="number"
                  placeholder="100"
                  value={radius}
                  onChange={(e) => setRadius(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleAddLocation} disabled={isSubmitting}>
                {isSubmitting ? 'Adding...' : 'Add Location'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Geofencing Toggle */}
      <Card>
        <CardHeader>
          <CardTitle>Geofencing Settings</CardTitle>
          <CardDescription>
            When enabled, employees must be within the specified radius of an office location to check in.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Enable Geofencing</p>
              <p className="text-sm text-muted-foreground">
                Validate employee location during check-in
              </p>
            </div>
            <Switch
              checked={geofencingEnabled}
              onCheckedChange={handleToggleGeofencing}
            />
          </div>
        </CardContent>
      </Card>

      {/* Locations Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            Office Locations
          </CardTitle>
          <CardDescription>Manage your office locations for geofencing</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded bg-muted" />
              ))}
            </div>
          ) : locations.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Latitude</TableHead>
                  <TableHead>Longitude</TableHead>
                  <TableHead>Radius (m)</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {locations.map((location) => (
                  <TableRow key={location.id}>
                    <TableCell className="font-medium">{location.name}</TableCell>
                    <TableCell>{location.latitude.toFixed(6)}</TableCell>
                    <TableCell>{location.longitude.toFixed(6)}</TableCell>
                    <TableCell>{location.radius_meters}</TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleDeleteLocation(location.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              No office locations configured
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default LocationsPage;