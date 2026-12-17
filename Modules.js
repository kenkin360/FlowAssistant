var Modules=Function.extend(Object, function () {
	var _=this(Modules);
	Modules=_[Modules];

	function Modules() {
		_['base'].apply(this, arguments);
		_(this).m_versions=[];
		_(this).m_loaded=[];
	}

	Modules.Default=new Modules();

	_['public'].Register=function (name, value) {
		(_(this).GetResource(name)).SetValue(value);
	};

	_['protected'].GetResource=function (name) {
		let version=(_(this).m_versions).findLast((resource) => resource.GetName()===name);
		if (undefined!==version) {
			return version;
		}
		let loaded=(_(this).m_loaded).find((entry) => entry[0]===name);
		return undefined===loaded?((Resource.Module).Default).GetInstance(name):loaded[4];
	};

	_['public'].Get=function (name) {
		return (_(this).GetResource(name))?.GetValue();
	};

	_['public'].GetList=function () {
		return (this.GetInstances()).map((resource) => resource.GetName());
	};

	_['public'].GetInstances=function () {
		return (((Resource.Module).Default).GetInstances()).filter((resource) => resource===_(this).GetResource(resource.GetName())?true===resource.IsLoaded():false);
	};

	_['public'].ReadAsync=function (name) {
		return ((Resource.Module).Default).ReadAsync(_(this).GetResource(name));
	};

	_['public'].InitializeAsync=async function () {
		for (let names=['ExecuteScript', 'Upscale', 'DrawRectangle'], i=names.length; i-->0; ) {
			await this.LoadAsync({name: names[i], source: Bundle.SourceUrl('extensions/'+names[i]+'.js')});
		}
	};

	_['protected'].LoadResourceAsync=async function (name, source) {
		let url=source instanceof Blob?URL.createObjectURL(source):source;
		try {
			return await (Resource.Module).CreateAsync(name, url);
		}
		finally {
			if (source instanceof Blob) {
				URL.revokeObjectURL(url);
			}
		}
	};

	_['public'].Install=function (resource) {
		let versions=_(this).m_versions;
		versions.push(resource);
		return resource.GetName()+' loaded. Reversible installations: '+versions.length+'.';
	};

	_['public'].LoadAsync=async function (args) {
		let name=args.name;
		if ((name==='Resource')||(name==='Modules')) {
			return name+' is loaded by the application and cannot be replaced at runtime.';
		}
		let loaded=(_(this).m_loaded).find((entry) => [name, args.source, args.sourceType].every((item, index) => item===entry[index]));
		if (undefined!==loaded) {
			return this.Install(loaded[3]);
		}
		let previous=_(this).GetResource(name);
		let source=args.source;
		if ((args.sourceType==='javascript')||(args.sourceType==='js')||(args.sourceType==='text')) {
			source=new Blob([source], {type: 'text/javascript'});
		}
		let resource=await _(this).LoadResourceAsync(name, source);
		(_(this).m_loaded).push([name, args.source, args.sourceType, resource, previous]);
		return this.Install(resource);
	};

	_['public'].Revert=function () {
		let version=(_(this).m_versions).pop();
		if (undefined===version) {
			return 'No module installation to restore.';
		}
		return 'Restored '+version.GetName()+'. Reversible installations: '+(_(this).m_versions).length+'.';
	};

	_['protected'].m_versions=null;
	_['protected'].m_loaded=null;
});
