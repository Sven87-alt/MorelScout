insert into public.community_species (code, german_name, scientific_name) values
 ('thimbleCap','Böhmische Verpel','Verpa bohemica'),
 ('thimbleConica','Fingerhutverpel','Verpa conica')
on conflict (code) do nothing;
